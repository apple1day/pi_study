#include "recorder.h"

#include <errno.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

static bool absent(const char *path)
{
    struct stat st;
    return stat(path, &st) < 0 && errno == ENOENT;
}

static bool create_temp(recorder_t *r, uint32_t seed, mov_sample_t *index)
{
    // FAT short names only. Never truncate a previous recording or recovery file.
    for (unsigned attempt = 0; attempt < 16; attempt++) {
        unsigned id = (unsigned)(seed + attempt);
        snprintf(r->final, sizeof r->final, TF_ROOT "/%08X.%s", id, index ? "MOV" : "JPG");
        if (!absent(r->final)) continue;
        char path[sizeof r->temp];
        snprintf(path, sizeof path, TF_ROOT "/%08X.TMP", id);
        int fd = open(path, O_WRONLY | O_CREAT | O_EXCL, 0666);
        if (fd < 0) {
            if (errno == EEXIST) continue;
            return false;
        }
        snprintf(r->temp, sizeof r->temp, "%s", path);
        r->file = fdopen(fd, "wb");
        if (!r->file) {
            close(fd);
            return false;
        }
        return !index || mov_begin(&r->mov, r->file, index, MAX_FRAMES, 640, 480);
    }
    return false;
}

static bool sync_file(recorder_t *r)
{
    int64_t start = rec_time_us();
    bool ok = fflush(r->file) == 0 && !ferror(r->file) && fsync(fileno(r->file)) == 0;
    int64_t elapsed = rec_time_us() - start;
    r->sync_us += elapsed;
    if (elapsed > r->max_sync_us) r->max_sync_us = elapsed;
    r->syncs++;
    return ok;
}

rec_result_t rec_append(recorder_t *r, mov_sample_t *index, uint32_t seed,
                        const uint8_t *data, size_t len, uint32_t ms, uint64_t free_bytes)
{
    if (r->failed || len > INT32_MAX || !mov_is_jpeg(data, len)) {
        r->failed = true;
        return REC_ERROR;
    }
    if (r->frames >= MAX_FRAMES || ms >= MAX_MS ||
        (uint64_t)r->bytes + len + RESERVE_BYTES > INT32_MAX)
        return REC_LIMIT;
    if (free_bytes < (uint64_t)len + RESERVE_BYTES) return REC_LOW_SPACE;

    int64_t start = rec_time_us();
    if (!r->file && !create_temp(r, seed, index)) {
        r->failed = true;
        return REC_ERROR;
    }
    bool ok = index ? mov_frame(&r->mov, data, len, ms)
                    : (r->frames == 0 && fwrite(data, 1, len, r->file) == len);
    int64_t elapsed = rec_time_us() - start;
    r->write_us += elapsed;
    if (elapsed > r->max_write_us) r->max_write_us = elapsed;
    if (!ok || ferror(r->file)) {
        r->failed = true;
        return REC_ERROR;
    }
    r->frames++;
    r->bytes = index ? r->mov.bytes : (uint32_t)len;
    if (len > r->largest_frame) r->largest_frame = (uint32_t)len;
    if (r->frames % 10 == 0 && !sync_file(r)) {
        r->failed = true;
        return REC_ERROR;
    }
    return REC_OK;
}

bool rec_close(recorder_t *r, bool publish, uint32_t stop_ms)
{
    if (!r->file) return false;
    bool ok = publish && !r->failed && r->frames;
    if (ok && r->mov.count) {
        int64_t start = rec_time_us();
        ok = mov_finish(&r->mov, stop_ms);
        r->seal_us = rec_time_us() - start;
        if (ok) r->bytes = r->mov.bytes;
    }
    if (ok && !sync_file(r)) ok = false;
    if (fclose(r->file) != 0) ok = false;
    r->file = NULL;
    struct stat st;
    // Single writer. FatFs f_rename additionally rejects existing destinations.
    return ok && stat(r->temp, &st) == 0 && st.st_size == (off_t)r->bytes
           && absent(r->final) && rename(r->temp, r->final) == 0;
}
