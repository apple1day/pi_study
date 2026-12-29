// Small, single-track QuickTime writer. See Apple's QuickTime File Format,
// video sample description ('jpeg') and time-to-sample atom ('stts').
#include "mov.h"

#include <string.h>

enum { FTYP = 20, DATA_START = FTYP + 8, TIMESCALE = 1000 };

static bool write_all(FILE *f, const void *p, size_t len)
{
    return fwrite(p, 1, len, f) == len && !ferror(f);
}

bool mov_is_jpeg(const uint8_t *jpeg, size_t bytes)
{
    return jpeg && bytes > 4 && jpeg[0] == 0xff && jpeg[1] == 0xd8
           && jpeg[bytes - 2] == 0xff && jpeg[bytes - 1] == 0xd9;
}

bool mov_begin(mov_t *m, FILE *file, mov_sample_t *samples, uint32_t capacity,
               uint16_t width, uint16_t height)
{
    static const uint8_t header[] = {
        0,0,0,FTYP, 'f','t','y','p', 'q','t',' ',' ', 0,0,2,0, 'q','t',' ',' ',
        0,0,0,0, 'm','d','a','t'  // unbounded until finish
    };
    if (!m || !file || !samples || !capacity || !width || !height ||
        ftell(file) != 0 || !write_all(file, header, sizeof header)) return false;
    *m = (mov_t){ .file=file, .samples=samples, .capacity=capacity,
                  .bytes=sizeof header, .width=width, .height=height };
    return true;
}

bool mov_frame(mov_t *m, const uint8_t *jpeg, size_t bytes, uint32_t timestamp_ms)
{
    // Allow for a fixed header < 1 KiB and 12 metadata bytes per sample.
    // Keep fseek offsets within signed 32-bit long even on larger hosts.
    if (!m || !m->file || m->count >= m->capacity || timestamp_ms == UINT32_MAX ||
        (m->count && timestamp_ms <= m->samples[m->count - 1].ms) ||
        bytes > INT32_MAX ||
        m->bytes + (uint64_t)bytes + 1024 + 12ULL * (m->count + 1) > INT32_MAX ||
        !mov_is_jpeg(jpeg, bytes)) return false;
    if (!write_all(m->file, jpeg, bytes)) {
        m->file = NULL;
        return false;
    }
    m->samples[m->count++] = (mov_sample_t){ .size=(uint32_t)bytes, .ms=timestamp_ms };
    m->bytes += (uint32_t)bytes;
    return true;
}

// Batch the many small big-endian fields without allocating a second index.
typedef struct {
    FILE *file;
    size_t used;
    uint8_t buf[512];
} writer_t;

static void flush_block(writer_t *w)
{
    if (w->file && w->used && !write_all(w->file, w->buf, w->used)) w->file = NULL;
    w->used = 0;
}

static void put(writer_t *w, const void *p, size_t len)
{
    // All fields written here are <= 32 bytes.
    if (w->used + len > sizeof w->buf) flush_block(w);
    memcpy(w->buf + w->used, p, len);
    w->used += len;
}

static void zero(writer_t *w, size_t len)
{
    static const uint8_t zeros[32] = {0};
    put(w, zeros, len);
}

static void u32(writer_t *w, uint32_t n)
{
    const uint8_t be[] = { (uint8_t)(n >> 24), (uint8_t)(n >> 16),
                           (uint8_t)(n >> 8), (uint8_t)n };
    put(w, be, sizeof be);
}

static void atom(writer_t *w, const char *type, uint32_t size)
{
    u32(w, size);
    put(w, type, 4);
}

static void matrix(writer_t *w)
{
    // Identity transform, 16.16 scale and 2.30 perspective.
    u32(w, 1U << 16); zero(w, 12);
    u32(w, 1U << 16); zero(w, 12);
    u32(w, 1U << 30);
}

static void handler(writer_t *w, const char *kind)
{
    atom(w, "hdlr", 33);
    zero(w, 4);
    put(w, kind, 8);
    zero(w, 13); // manufacturer, flags, mask, empty Pascal name
}

static void description(writer_t *w, const mov_t *m)
{
    atom(w, "stsd", 102);
    u32(w, 0); u32(w, 1); // one sample description
    atom(w, "jpeg", 86);
    zero(w, 4); u32(w, 1); // reserved + self-contained data reference #1
    zero(w, 8); // version, revision, vendor
    u32(w, 0); u32(w, 512); // temporal and spatial quality
    u32(w, ((uint32_t)m->width << 16) | m->height);
    u32(w, 72U << 16); u32(w, 72U << 16);
    u32(w, 0); // variable sample size
    put(w, "\0\1\4JPEG", 7); zero(w, 27); // one frame/sample + Pascal name
    u32(w, 0x0018ffff); // 24-bit color, no color table
}

static uint32_t movie(writer_t *w, const mov_t *m, uint32_t stop)
{
    const uint32_t n = m->count;
    const uint32_t duration = stop - m->samples[0].ms;
    const uint32_t stts = 16 + 8*n, stsz = 20 + 4*n;
    const uint32_t stbl = 8 + 102 + stts + 28 + stsz + 20;
    const uint32_t minf = 8 + 20 + 33 + 36 + stbl;
    const uint32_t mdia = 8 + 32 + 33 + minf;
    const uint32_t trak = 8 + 92 + mdia;
    const uint32_t moov = 8 + 108 + trak;

    atom(w, "moov", moov);
    atom(w, "mvhd", 108);
    zero(w, 12); u32(w, TIMESCALE); u32(w, duration);
    u32(w, 1U << 16); u32(w, 1U << 24); zero(w, 8);
    matrix(w); zero(w, 24); u32(w, 2); // next track ID
    atom(w, "trak", trak);
    atom(w, "tkhd", 92);
    u32(w, 3); zero(w, 8); u32(w, 1); u32(w, 0); u32(w, duration);
    zero(w, 16); matrix(w);
    u32(w, (uint32_t)m->width << 16); u32(w, (uint32_t)m->height << 16);
    atom(w, "mdia", mdia);
    atom(w, "mdhd", 32);
    zero(w, 12); u32(w, TIMESCALE); u32(w, duration); zero(w, 4);
    handler(w, "mhlrvide");
    atom(w, "minf", minf);
    atom(w, "vmhd", 20); u32(w, 1); zero(w, 8);
    handler(w, "dhlrurl ");
    atom(w, "dinf", 36);
    atom(w, "dref", 28); u32(w, 0); u32(w, 1);
    atom(w, "url ", 12); u32(w, 1);

    // One contiguous chunk. Every sample is independently decodable (no stss).
    atom(w, "stbl", stbl);
    description(w, m);
    atom(w, "stts", stts); u32(w, 0); u32(w, n);
    for (uint32_t i = 0; i < n; i++) {
        uint32_t end = i + 1 < n ? m->samples[i + 1].ms : stop;
        u32(w, 1); u32(w, end - m->samples[i].ms);
    }
    atom(w, "stsc", 28); u32(w, 0); u32(w, 1);
    u32(w, 1); u32(w, n); u32(w, 1);
    atom(w, "stsz", stsz); zero(w, 8); u32(w, n);
    for (uint32_t i = 0; i < n; i++) u32(w, m->samples[i].size);
    atom(w, "stco", 20); u32(w, 0); u32(w, 1); u32(w, DATA_START);
    flush_block(w);
    return moov;
}

bool mov_finish(mov_t *m, uint32_t stop_ms)
{
    if (!m || !m->file || !m->count) return false;
    uint32_t last = m->samples[m->count - 1].ms;
    if (stop_ms < last) return false;
    if (stop_ms == last) stop_ms++; // display even a single frame
    FILE *file = m->file;
    m->file = NULL; // sealing the stream is a one-shot operation
    writer_t w = { .file=file };
    uint32_t size = movie(&w, m, stop_ms);
    if (!w.file || fflush(file) != 0 || ftell(file) != (long)(m->bytes + size) ||
        fseek(file, FTYP, SEEK_SET) != 0) return false;
    u32(&w, m->bytes - FTYP);
    flush_block(&w);
    if (!w.file || fflush(file) != 0 ||
        fseek(file, (long)(m->bytes + size), SEEK_SET) != 0) return false;
    m->bytes += size;
    return true;
}
