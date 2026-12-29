// Exercise the production recorder on a real temporary directory. Redirect
// only the I/O calls under test, including those inside MOV finalization.
#define _POSIX_C_SOURCE 200809L
#define TF_ROOT "."
#include <assert.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "../../examples/xiao_tf_camera/main/recorder.h"

enum fault { NONE, SHORT_WRITE, FLUSH, SYNC, CLOSE, SIZE_MISMATCH, RENAME };
static enum fault fault;

static bool inject(enum fault op)
{
    if (fault != op) return false;
    fault = NONE;
    return true;
}

static int test_close(FILE *f)
{
    if (inject(SIZE_MISMATCH)) assert(ftruncate(fileno(f), 1) == 0);
    int result = fclose(f);
    return inject(CLOSE) ? EOF : result;
}

#define fwrite(p, s, n, f) fwrite(p, s, (n) - inject(SHORT_WRITE), f)
#define fflush(f) (inject(FLUSH) ? EOF : fflush(f))
#define fsync(fd) (inject(SYNC) ? -1 : fsync(fd))
#define fclose test_close
#define rename(a, b) (inject(RENAME) ? -1 : rename(a, b))
#include "../../examples/xiao_tf_camera/main/mov.c"
#include "../../examples/xiao_tf_camera/main/recorder.c"
#undef fwrite
#undef fflush
#undef fsync
#undef fclose
#undef rename

int64_t rec_time_us(void)
{
    static int64_t us;
    return ++us;
}

// Marker-only fixture. tests/tf_mov covers actual JPEG decoding.
static const uint8_t jpg[] = { 0xff, 0xd8, 1, 2, 0xff, 0xd9 };
static mov_sample_t samples[MAX_FRAMES];

static rec_result_t append(recorder_t *r, bool video, uint32_t ms, uint64_t room)
{
    return rec_append(r, video ? samples : NULL, 1, jpg, sizeof jpg, ms, room);
}

static void expect_contents(const char *path, const void *data, size_t len)
{
    uint8_t buf[16];
    FILE *f = fopen(path, "rb");
    assert(f && fread(buf, 1, sizeof buf, f) == len && !memcmp(buf, data, len));
    assert(fclose(f) == 0 && unlink(path) == 0);
}

static void plant(const char *path)
{
    FILE *f = fopen(path, "wb");
    assert(f && fputs("old", f) >= 0 && fclose(f) == 0);
}

static void photo(void)
{
    recorder_t r = {0};
    plant("00000001.JPG");
    plant("00000002.TMP");
    assert(append(&r, false, 0, UINT64_MAX) == REC_OK);
    assert(rec_close(&r, true, 0));
    assert(!r.file && r.frames == 1 && r.bytes == sizeof jpg && r.syncs == 1);
    assert(absent(r.temp) && !strcmp(r.final, "./00000003.JPG"));
    expect_contents(r.final, jpg, sizeof jpg);
    expect_contents("00000001.JPG", "old", 3);
    expect_contents("00000002.TMP", "old", 3);

    r = (recorder_t){0};
    assert(append(&r, false, 0, UINT64_MAX) == REC_OK);
    plant(r.final); // target appeared after opening TMP
    assert(!rec_close(&r, true, 0));
    expect_contents(r.final, "old", 3);
    expect_contents(r.temp, jpg, sizeof jpg);
}

static void video(void)
{
    recorder_t r = {0};
    const uint64_t minimum = RESERVE_BYTES + sizeof jpg;
    assert(append(&r, true, 0, minimum - 1) == REC_LOW_SPACE);
    assert(!r.file && !r.frames && !rec_close(&r, true, 0));
    for (unsigned i = 0; i < 11; ++i)
        assert(append(&r, true, 100*i, minimum) == REC_OK);
    assert(r.frames == 11 && r.syncs == 1 && r.largest_frame == sizeof jpg);
    assert(append(&r, true, 1100, minimum - 1) == REC_LOW_SPACE);
    assert(rec_close(&r, true, 1100) && r.syncs == 2 && r.frames == 11);
    assert(r.write_us == 11 && r.max_write_us == 1 && r.sync_us == 2 &&
           r.max_sync_us == 1 && r.seal_us == 1);
    struct stat st;
    assert(absent(r.temp) && stat("00000001.MOV", &st) == 0);
    assert(st.st_size == r.bytes && r.bytes > sizeof jpg * r.frames);
    assert(unlink(r.final) == 0);
}

static void limits(void)
{
    recorder_t r = { .bytes = INT32_MAX - RESERVE_BYTES - sizeof jpg + 1 };
    assert(append(&r, true, 0, UINT64_MAX) == REC_LIMIT && !r.file);
    r = (recorder_t){0};
    assert(append(&r, true, MAX_MS - 1, UINT64_MAX) == REC_OK);
    assert(append(&r, true, MAX_MS, UINT64_MAX) == REC_LIMIT);
    assert(rec_close(&r, true, MAX_MS) && unlink(r.final) == 0);
    r = (recorder_t){0};
    for (unsigned i = 0; i < MAX_FRAMES; ++i)
        assert(append(&r, true, i, UINT64_MAX) == REC_OK);
    assert(append(&r, true, MAX_FRAMES, UINT64_MAX) == REC_LIMIT);
    assert(rec_close(&r, true, MAX_FRAMES) && unlink(r.final) == 0);
}

static void expect_tmp(recorder_t *r, bool publish)
{
    assert(!rec_close(r, publish, 1000));
    assert(fault == NONE && !r->file && absent(r->final));
    assert(unlink(r->temp) == 0);
}

static void failures(void)
{
    // Abort, or fail while sealing, syncing, closing or publishing a movie.
    for (enum fault op = NONE; op <= RENAME; ++op) {
        recorder_t r = {0};
        assert(append(&r, true, 0, UINT64_MAX) == REC_OK);
        fault = op;
        expect_tmp(&r, op != NONE);
    }
    recorder_t r = {0};
    fault = SHORT_WRITE;
    assert(append(&r, false, 0, UINT64_MAX) == REC_ERROR);
    assert(r.failed && !r.frames);
    expect_tmp(&r, true);

    r = (recorder_t){0};
    for (unsigned i = 0; i < 9; ++i)
        assert(append(&r, true, i, UINT64_MAX) == REC_OK);
    fault = SYNC;
    assert(append(&r, true, 9, UINT64_MAX) == REC_ERROR && r.failed);
    assert(append(&r, true, 10, UINT64_MAX) == REC_ERROR);
    expect_tmp(&r, true);
}

int main(void)
{
    char dir[] = "/tmp/pi-recorder-XXXXXX";
    assert(mkdtemp(dir) && chdir(dir) == 0);
    photo();
    video();
    limits();
    failures();
    assert(chdir("/") == 0 && rmdir(dir) == 0); // catches leaked files
    puts("TF recorder tests passed");
    return 0;
}
