// Build fixtures with the same writer as the device, including aborted writes.
#include "mov.h"

#include <assert.h>
#include <stdlib.h>

static mov_sample_t index_buf[3000];
static uint8_t jpeg[128 * 1024];

static size_t read_jpeg(const char *path)
{
    FILE *f = fopen(path, "rb");
    assert(f);
    size_t n = fread(jpeg, 1, sizeof jpeg, f);
    assert(feof(f) && mov_is_jpeg(jpeg, n));
    assert(fclose(f) == 0);
    return n;
}

static void check_errors(size_t n)
{
    mov_t m = {0};
    FILE *f = tmpfile();
    assert(f);
    assert(!mov_begin(&m, f, NULL, 1, 640, 480));
    assert(!mov_begin(&m, f, index_buf, 0, 640, 480));
    assert(!mov_begin(&m, f, index_buf, 2, 0, 480));
    assert(mov_begin(&m, f, index_buf, 2, 640, 480));
    assert(!mov_finish(&m, 0));
    assert(!mov_frame(&m, NULL, 1, 0));
    assert(!mov_frame(&m, jpeg, SIZE_MAX, 0));
    assert(!mov_frame(&m, jpeg + 1, n - 1, 0));
    assert(!mov_frame(&m, jpeg, n - 1, 0));
    assert(!mov_frame(&m, jpeg, n, UINT32_MAX));
    assert(m.count == 0 && m.bytes == 28 && ftell(f) == 28);
    assert(mov_frame(&m, jpeg, n, 10));
    assert(!mov_frame(&m, jpeg, n, 10));
    assert(!mov_frame(&m, jpeg, n, 9));
    assert(!mov_finish(&m, 9));
    assert(mov_frame(&m, jpeg, n, 11));
    assert(!mov_frame(&m, jpeg, n, 12));
    assert(m.count == 2 && m.bytes == 28 + 2*n);
    assert(fclose(f) == 0);

#ifdef __linux__
    // Limit writable space mid-image or mid-index. A short write must not
    // increment count, and a partially written movie must never be sealed.
    char *buf = malloc(n + 100);
    assert(buf);
    for (int i = 0; i < 2; i++) {
        f = fmemopen(buf, i == 0 ? n : n + 100, "wb");
        assert(f && setvbuf(f, NULL, _IONBF, 0) == 0);
        assert(mov_begin(&m, f, index_buf, 2, 640, 480));
        assert(mov_frame(&m, jpeg, n, 10) == (i != 0));
        assert(m.count == (uint32_t)i);
        assert(!mov_finish(&m, 20));
        assert(ferror(f));
        fclose(f);
    }
    free(buf);
#endif
}

int main(void)
{
    size_t n = read_jpeg("1.jpg");
    check_errors(n);
    mov_t m;
    FILE *f = fopen("one.mov", "wb");
    assert(mov_begin(&m, f, index_buf, 1, 640, 480));
    assert(mov_frame(&m, jpeg, n, 15));
    assert(mov_finish(&m, 15));
    assert(!mov_finish(&m, 16));
    assert(!mov_frame(&m, jpeg, n, 17));
    assert(ftell(f) == (long)m.bytes);
    assert(fclose(f) == 0);

    for (int seal = 0; seal < 2; seal++) {
        f = fopen(seal ? "variable.mov" : "power.tmp", "wb");
        assert(mov_begin(&m, f, index_buf, 3, 640, 480));
        n = read_jpeg("1.jpg"); assert(mov_frame(&m, jpeg, n, 35));
        n = read_jpeg("2.jpg"); assert(mov_frame(&m, jpeg, n, 135));
        n = read_jpeg("3.jpg"); assert(mov_frame(&m, jpeg, n, 372));
        if (seal) assert(mov_finish(&m, 463));
        assert(m.count == 3 && ftell(f) == (long)m.bytes);
        assert(fclose(f) == 0);
    }

    n = read_jpeg("black.jpg");
    f = fopen("limit.mov", "wb");
    assert(mov_begin(&m, f, index_buf, 3000, 640, 480));
    for (uint32_t i = 0; i < 3000; i++) assert(mov_frame(&m, jpeg, n, 100*i));
    assert(mov_finish(&m, 300000));
    assert(m.count == 3000 && ftell(f) == (long)m.bytes);
    assert(m.bytes - 3000*n + sizeof index_buf < 128 * 1024);
    assert(fclose(f) == 0);
}
