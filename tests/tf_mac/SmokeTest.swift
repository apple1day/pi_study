// Synthetic input only. Exercise the firmware writer and the native macOS decoder.
import AVFoundation
import CoreGraphics
import CoreVideo
import Darwin
import Foundation
import ImageIO

private func writeFixture(_ url: URL) {
    let context = CGContext(data: nil, width: 640, height: 480, bitsPerComponent: 8,
                            bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    let file = fopen(url.path, "wb")!
    var movie = mov_t()
    var samples = Array(repeating: mov_sample_t(), count: 3)
    samples.withUnsafeMutableBufferPointer { buffer in
        precondition(mov_begin(&movie, file, buffer.baseAddress, 3, 640, 480))
        for timestamp in [UInt32(500), 600, 750] {
            context.setFillColor(red: CGFloat(timestamp - 500) / 250, green: 0, blue: 0.5, alpha: 1)
            context.fill(CGRect(x: 0, y: 0, width: 640, height: 480))
            let jpeg = CFDataCreateMutable(nil, 0)!
            let destination = CGImageDestinationCreateWithData(jpeg, "public.jpeg" as CFString, 1, nil)!
            CGImageDestinationAddImage(destination, context.makeImage()!, nil)
            precondition(CGImageDestinationFinalize(destination))
            precondition(mov_frame(&movie, CFDataGetBytePtr(jpeg), CFDataGetLength(jpeg), timestamp))
        }
        precondition(mov_finish(&movie, 900))
    }
    precondition(fclose(file) == 0)
}

@main
struct SmokeTest {
    static func main() async throws {
        let url = URL(fileURLWithPath: CommandLine.arguments[1])
        writeFixture(url)
        let asset = AVURLAsset(url: url)
        let tracks = try await asset.load(.tracks)
        precondition(tracks.count == 1 && tracks[0].mediaType == .video, "Expected video only")
        let duration = try await asset.load(.duration)
        precondition(duration == CMTime(value: 400, timescale: 1000), "Wrong duration: \(duration)")

        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: tracks[0], outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        precondition(reader.canAdd(output))
        reader.add(output)
        precondition(reader.startReading(), "Cannot read MOV: \(String(describing: reader.error))")
        var timestamps: [CMTime] = []
        while let sample = output.copyNextSampleBuffer() {
            guard let image = CMSampleBufferGetImageBuffer(sample) else { fatalError("No decoded pixels") }
            precondition(CVPixelBufferGetWidth(image) == 640 && CVPixelBufferGetHeight(image) == 480)
            timestamps.append(CMSampleBufferGetPresentationTimeStamp(sample))
        }
        precondition(reader.status == .completed, "Decode failed: \(String(describing: reader.error))")
        let expected = [0, 100, 250].map { CMTime(value: Int64($0), timescale: 1000) }
        precondition(timestamps == expected, "Unexpected sample count or PTS: \(timestamps)")
        print("AVFoundation decoded 3 silent VGA frames at 0, 100, 250 ms (400 ms total)")
    }
}
