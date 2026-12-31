import { readFileSync } from 'node:fs';

// Both the single-file export and the flat Sites release omit dist/examples/.
export function embedVisionExample(source) {
  const link = 'href="examples/vision_capture.py" download';
  if (!source.includes(link)) throw Error('Review the vision example download link');
  const data = readFileSync(new URL('../dist/examples/vision_capture.py', import.meta.url)).toString('base64');
  return source.replace(link, `href="data:text/plain;base64,${data}" download="vision_capture.py"`);
}
