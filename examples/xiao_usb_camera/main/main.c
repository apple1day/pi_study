// Lesson 24 bench example. See docs/XIAO_CAMERA.md before powering the fixture.
// One direct USB MSC drive. BOOT in idle ejects it. Reset to remount.
#include <errno.h>
#include <fcntl.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_camera.h"
#include "esp_intr_alloc.h"
#include "esp_log.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "usb/msc_host_vfs.h"
#include "usb/usb_host.h"

#define KEY GPIO_NUM_2
#define LED GPIO_NUM_4
#define EJECT_KEY GPIO_NUM_0
#define TAG "sense"
enum { CAM_OFF, CAM_IDLE, CAM_PHOTO, CAM_VIDEO, CAM_STOP };
static atomic_int mode;
static atomic_bool removed;
static QueueHandle_t addresses;
static const camera_config_t cam = {
    .pin_pwdn=-1, .pin_reset=-1, .pin_xclk=10, .pin_sccb_sda=40, .pin_sccb_scl=39,
    .pin_d0=15, .pin_d1=17, .pin_d2=18, .pin_d3=16, .pin_d4=14,
    .pin_d5=12, .pin_d6=11, .pin_d7=48, .pin_vsync=38, .pin_href=47, .pin_pclk=13,
    .xclk_freq_hz=20000000, .ledc_timer=LEDC_TIMER_0, .ledc_channel=LEDC_CHANNEL_0,
    .pixel_format=PIXFORMAT_JPEG, .frame_size=FRAMESIZE_VGA, .jpeg_quality=14,
    .fb_count=1, .fb_location=CAMERA_FB_IN_PSRAM, .grab_mode=CAMERA_GRAB_WHEN_EMPTY,
};

static void usb_events(void *arg)
{
    uint32_t flags;
    for (;;) ESP_ERROR_CHECK(usb_host_lib_handle_events(portMAX_DELAY, &flags));
}

static void msc_event(const msc_host_event_t *e, void *arg)
{
    if (e->event == MSC_DEVICE_CONNECTED) xQueueSend(addresses, &e->device.address, 0);
    if (e->event == MSC_DEVICE_DISCONNECTED) removed = true;
}

// A blocking write must not cause a lost stop click. Wait for release on boot.
static void keys(void *arg)
{
    bool down = true, last = true;
    int64_t changed = 0, pressed = 0;
    while (mode != CAM_OFF) {
        vTaskDelay(pdMS_TO_TICKS(10));
        int64_t now = esp_timer_get_time();
        bool raw = !gpio_get_level(KEY);
        if (raw != last) { changed = now; last = raw; }
        if (raw != down && now - changed >= 30000) {
            down = raw;
            if (down) {
                int expected = CAM_VIDEO;
                atomic_compare_exchange_strong(&mode, &expected, CAM_STOP);
                pressed = expected == CAM_IDLE ? changed : 0;
            }
        }
        const bool held = pressed && (raw ? now : changed) - pressed >= 2000000;
        if (pressed && (!down || held)) {
            int expected = CAM_IDLE;
            atomic_compare_exchange_strong(&mode, &expected, held ? CAM_VIDEO : CAM_PHOTO);
            pressed = 0;
        }
    }
    vTaskDelete(NULL);
}

static bool capture(bool video)
{
    // 8.3 names work with FatFs long filenames disabled. Never format or overwrite.
    char tmp[32], dst[32];
    unsigned id = (unsigned)esp_random();
    snprintf(tmp, sizeof tmp, "/usb/%08X.TMP", id);
    snprintf(dst, sizeof dst, "/usb/%08X.%s", id, video ? "MJP" : "JPG");
    struct stat st;
    if (removed || stat(dst, &st) == 0 || errno != ENOENT) return false;
    int fd = open(tmp, O_CREAT | O_EXCL | O_WRONLY, 0666);
    if (fd < 0) return false;

    bool lit = gpio_set_level(LED, 1) == ESP_OK;
    bool started = lit && !removed && esp_camera_init(&cam) == ESP_OK;
    bool ok = started;
    unsigned frames = 0;
    int64_t begin = esp_timer_get_time();
    while (ok && !removed && (!video || mode == CAM_VIDEO)) {
        int64_t tick = esp_timer_get_time();
        camera_fb_t *fb = esp_camera_fb_get();
        if (!fb) { ok = false; break; }
        uint64_t room = 0;
        ok = !removed && fb->format == PIXFORMAT_JPEG && fb->len > 0
             && esp_vfs_fat_info("/usb", NULL, &room) == ESP_OK
             && room >= fb->len + 131072ULL && !removed
             && write(fd, fb->buf, fb->len) == (ssize_t)fb->len;
        esp_camera_fb_return(fb);
        if (!ok) break;
        if (++frames % 10 == 0) ok = !removed && fsync(fd) == 0;
        if (!video || esp_timer_get_time() - begin >= 300000000LL) break;
        while (ok && !removed && mode == CAM_VIDEO && esp_timer_get_time() - tick < 100000)
            vTaskDelay(pdMS_TO_TICKS(10));
    }
    if (started && esp_camera_deinit() != ESP_OK) ok = false;
    if (removed || !frames || fsync(fd) != 0) ok = false;
    if (close(fd) != 0) ok = false;
    ok = ok && !removed && rename(tmp, dst) == 0 && !removed;
    gpio_set_level(LED, 0);
    if (ok) ESP_LOGI(TAG, "%s: %u frames in %lld ms", dst, frames,
                     (long long)((esp_timer_get_time() - begin) / 1000));
    return ok;
}

void app_main(void)
{
    const gpio_config_t input = { .pin_bit_mask=(1ULL<<KEY)|(1ULL<<EJECT_KEY),
        .mode=GPIO_MODE_INPUT, .pull_up_en=GPIO_PULLUP_ENABLE };
    ESP_ERROR_CHECK(gpio_config(&input));
    ESP_ERROR_CHECK(gpio_set_direction(LED, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(LED, 0));
    addresses = xQueueCreate(1, sizeof(uint8_t));
    if (!addresses) return;
    const usb_host_config_t host = { .intr_flags=ESP_INTR_FLAG_LEVEL1 };
    ESP_ERROR_CHECK(usb_host_install(&host));
    if (xTaskCreate(usb_events, "usb", 4096, NULL, 3, NULL) != pdPASS) return;
    const msc_host_driver_config_t msc = { .create_backround_task=true,
        .task_priority=5, .stack_size=4096, .callback=msc_event };
    ESP_ERROR_CHECK(msc_host_install(&msc));
    ESP_LOGI(TAG, "Host ready, enable the protected 5V output and insert one drive");
    uint8_t addr;
    xQueueReceive(addresses, &addr, portMAX_DELAY);
    msc_host_device_handle_t dev = NULL;
    msc_host_vfs_handle_t vfs = NULL;
    const esp_vfs_fat_mount_config_t fat = { .format_if_mount_failed=false, .max_files=2 };
    if (removed || msc_host_install_device(addr, &dev) != ESP_OK) {
        ESP_LOGE(TAG, "MSC install failed, reset"); return;
    }
    if (msc_host_vfs_register(dev, "/usb", &fat, &vfs) != ESP_OK || !vfs) {
        ESP_LOGE(TAG, "FAT mount failed, no formatting");
    } else {
        mode = CAM_IDLE;
        if (xTaskCreate(keys, "keys", 2560, NULL, 2, NULL) == pdPASS) {
            ESP_LOGI(TAG, "ready");
            while (!removed) {
                int cmd = mode;
                if (cmd == CAM_IDLE && !gpio_get_level(EJECT_KEY)) break;
                if (cmd == CAM_PHOTO || cmd == CAM_VIDEO) {
                    if (!capture(cmd == CAM_VIDEO)) {
                        ESP_LOGE(TAG, "capture failed, check free space and TMP"); break;
                    }
                    mode = CAM_IDLE;
                } else if (cmd == CAM_STOP) mode = CAM_IDLE;
                vTaskDelay(pdMS_TO_TICKS(10));
            }
        }
        mode = CAM_OFF;
        if (msc_host_vfs_unregister(vfs) != ESP_OK) {
            ESP_LOGE(TAG, "unmount error, reset"); return;
        }
    }
    if (msc_host_uninstall_device(dev) != ESP_OK || removed)
        ESP_LOGE(TAG, "USB disconnected or cleanup error, inspect drive and reset");
    else ESP_LOGI(TAG, "unmounted, reset to remount");
}
