// Lesson 24. Use only with consent and a working, externally visible LED.
// One FAT32 card in the Sense expansion slot. No microphone or USB Host.
#include <inttypes.h>
#include <stdlib.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "driver/sdspi_host.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "esp_vfs_fat.h"
#include "sdmmc_cmd.h"
#include "../../sense_common/camera.h"
#include "../../sense_common/shutter.h"
#include "frames.h"

#define TAG "tf-camera"
static atomic_int mode;
static atomic_uint last_video_ms;

bool stop_requested(uint32_t *stop_ms)
{
    if (mode != CAM_STOP) return false;
    *stop_ms = last_video_ms;
    return true;
}

void wait_tick(void)
{
    vTaskDelay(pdMS_TO_TICKS(10));
}

int64_t rec_time_us(void)
{
    return esp_timer_get_time();
}

static void keys(void *arg)
{
    shutter_t shutter = SHUTTER_INIT;
    for (;;) {
        wait_tick();
        if (mode == CAM_OFF) {
            shutter = (shutter_t)SHUTTER_INIT;
            continue;
        }
        int64_t now = rec_time_us();
        // Publish the timestamp before shutter_poll can transition to CAM_STOP.
        if (mode == CAM_VIDEO) last_video_ms = (uint32_t)(now / 1000);
        shutter_poll(&shutter, &mode, !gpio_get_level(KEY), now);
    }
}

typedef struct { size_t internal, psram; } memory_t;

static memory_t free_memory(void)
{
    return (memory_t) {
        heap_caps_get_free_size(MALLOC_CAP_8BIT | MALLOC_CAP_INTERNAL),
        heap_caps_get_free_size(MALLOC_CAP_8BIT | MALLOC_CAP_SPIRAM)
    };
}

// Only the capture task updates these counters.
static memory_t minimum;

static void sample_minimum(void)
{
    memory_t now = free_memory();
    if (now.internal < minimum.internal) minimum.internal = now.internal;
    if (now.psram < minimum.psram) minimum.psram = now.psram;
}

bool available_bytes(uint64_t *room)
{
    sample_minimum();
    return esp_vfs_fat_info(TF_ROOT, NULL, room) == ESP_OK;
}

typedef enum { READY, REMOUNT, HALT } next_t;

static next_t capture(bool video)
{
    uint64_t room;
    if (esp_vfs_fat_info(TF_ROOT, NULL, &room) != ESP_OK || room <= RESERVE_BYTES) {
        ESP_LOGE(TAG, "cannot read free space or card full");
        return REMOUNT;
    }
    memory_t before = free_memory();
    minimum = before;
    mov_sample_t *index = NULL;
    if (video) {
        index = heap_caps_calloc(MAX_FRAMES, sizeof *index, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
        if (!index) {
            ESP_LOGE(TAG, "no PSRAM for video index");
            return READY;
        }
    }
    if (gpio_set_level(LED, 1) != ESP_OK) {
        free(index);
        ESP_LOGE(TAG, "cannot drive front LED, capture disabled");
        return HALT;
    }
    int64_t lit_us = rec_time_us();
    camera_config_t config = cam;
    config.jpeg_buffer_size = 128 * 1024; // headroom for high-detail VGA frames in PSRAM
    bool started = esp_camera_init(&config) == ESP_OK;
    sample_minimum();
    recorder_t r = {0};
    clip_t clip = { .result = REC_ERROR };
    if (started) clip = collect_frames(&r, index, esp_random());
    sample_minimum();
    rec_result_t result = clip.result;
    uint32_t ms = clip.duration_ms;
    bool stopped = !started || esp_camera_deinit() == ESP_OK;
    bool saved = rec_close(&r, stopped && result != REC_ERROR, ms);
    free(index);
    // Keep even a fast still visible. Do not signal "off" if shutdown failed.
    while (rec_time_us() - lit_us < 200000) vTaskDelay(pdMS_TO_TICKS(10));
    if (!stopped || gpio_set_level(LED, 0) != ESP_OK) {
        ESP_LOGE(TAG, "camera/LED shutdown failed, power off and inspect");
        return HALT;
    }

    if (result == REC_LOW_SPACE) ESP_LOGW(TAG, "low space, stopped before next frame");
    if (result == REC_LIMIT) ESP_LOGW(TAG, "clip limit reached");
    if (!saved) {
        if (!r.frames && result == REC_OK) {
            ESP_LOGI(TAG, "cancelled before first frame");
            return READY;
        }
        ESP_LOGE(TAG, "capture failed, check camera/card and %s",
                 r.temp[0] ? r.temp : "free space");
        return REMOUNT;
    }
    ESP_LOGI(TAG, "saved %s frames=%" PRIu32 " bytes=%" PRIu32
             " duration_ms=%" PRIu32 " peak_frame_B=%" PRIu32,
             r.final, r.frames, r.bytes, ms, r.largest_frame);
    if (video) ESP_LOGI(TAG, "average_fps=%.2f", 1000.0 * r.frames / ms);
    ESP_LOGI(TAG, "write_us=%lld max_write_us=%lld syncs=%u sync_us=%lld"
             " max_sync_us=%lld seal_us=%lld", (long long)r.write_us,
             (long long)r.max_write_us, r.syncs, (long long)r.sync_us,
             (long long)r.max_sync_us, (long long)r.seal_us);
    ESP_LOGI(TAG, "sampled_peak_used_B internal=%zu psram=%zu"
             " min_free_B internal=%zu psram=%zu",
             before.internal - minimum.internal, before.psram - minimum.psram,
             minimum.internal, minimum.psram);
    return result == REC_LOW_SPACE ? REMOUNT : READY;
}

static next_t run_mounted(void)
{
    uint64_t total, room;
    if (esp_vfs_fat_info(TF_ROOT, &total, &room) != ESP_OK) {
        ESP_LOGE(TAG, "FAT space query failed");
        return REMOUNT;
    }
    ESP_LOGI(TAG, "ready total_B=%llu free_B=%llu, BOOT in idle to eject",
             (unsigned long long)total, (unsigned long long)room);
    mode = CAM_IDLE;
    for (;;) {
        vTaskDelay(pdMS_TO_TICKS(10));
        int cmd = mode;
        if (cmd == CAM_IDLE && !gpio_get_level(EJECT_KEY)) {
            vTaskDelay(pdMS_TO_TICKS(40));
            int idle = CAM_IDLE;
            if (!gpio_get_level(EJECT_KEY) &&
                atomic_compare_exchange_strong(&mode, &idle, CAM_OFF)) return REMOUNT;
        } else if (cmd == CAM_PHOTO || cmd == CAM_VIDEO) {
            next_t next = capture(cmd == CAM_VIDEO);
            if (next != READY) return next;
            mode = CAM_IDLE;
        } else if (cmd == CAM_STOP) {
            mode = CAM_IDLE;
        }
    }
}

static void wait_for_boot(int level)
{
    // Require a fresh stable press after an eject or a failed mount.
    for (;;) {
        while (gpio_get_level(EJECT_KEY) != level) vTaskDelay(pdMS_TO_TICKS(20));
        vTaskDelay(pdMS_TO_TICKS(40));
        if (gpio_get_level(EJECT_KEY) == level) return;
    }
}

void app_main(void)
{
    const gpio_config_t input = { .pin_bit_mask = (1ULL << KEY) | (1ULL << EJECT_KEY),
        .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_ENABLE };
    ESP_ERROR_CHECK(gpio_config(&input));
    ESP_ERROR_CHECK(gpio_set_direction(LED, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(LED, 0));
    if (xTaskCreate(keys, "keys", 2560, NULL, 2, NULL) != pdPASS) {
        ESP_LOGE(TAG, "shutter task failed");
        return;
    }

    sdmmc_host_t host = SDSPI_HOST_DEFAULT();
    const spi_bus_config_t bus = {
        .sclk_io_num = GPIO_NUM_7, .miso_io_num = GPIO_NUM_8, .mosi_io_num = GPIO_NUM_9,
        .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = 4096
    };
    sdspi_device_config_t slot = SDSPI_DEVICE_CONFIG_DEFAULT();
    slot.host_id = host.slot;
    slot.gpio_cs = GPIO_NUM_21;
    const esp_vfs_fat_mount_config_t fat = {
        .format_if_mount_failed = false, .max_files = 2, .disk_status_check_enable = true
    };
    for (;;) {
        esp_err_t err = spi_bus_initialize(host.slot, &bus, SDSPI_DEFAULT_DMA);
        if (err != ESP_OK) {
            ESP_LOGE(TAG, "SPI init failed: %s, reset", esp_err_to_name(err));
            return;
        }
        sdmmc_card_t *card = NULL;
        next_t next = REMOUNT;
        err = esp_vfs_fat_sdspi_mount(TF_ROOT, &host, &slot, &fat, &card);
        if (err == ESP_OK) {
            next = run_mounted();
            mode = CAM_OFF;
            if (esp_vfs_fat_sdcard_unmount(TF_ROOT, card) != ESP_OK) {
                ESP_LOGE(TAG, "unmount failed, power off and inspect card");
                return;
            }
            ESP_LOGI(TAG, "unmounted");
        } else {
            ESP_LOGE(TAG, "mount failed: %s, no formatting", esp_err_to_name(err));
            if (err == ESP_ERR_NO_MEM) next = HALT;
        }
        if (spi_bus_free(host.slot) != ESP_OK || next == HALT) {
            ESP_LOGE(TAG, "stopped, power off and inspect");
            return;
        }
        ESP_LOGI(TAG, "offline, insert a checked FAT32 card and press BOOT to retry");
        wait_for_boot(1);
        wait_for_boot(0);
        wait_for_boot(1);
    }
}
