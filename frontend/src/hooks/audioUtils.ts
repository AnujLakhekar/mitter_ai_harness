export const SPEECH_SAMPLE_RATE = 16000;

export function mergePcmChunks(chunks: readonly Float32Array[]) {
  const totalLength = chunks.reduce((length, chunk) => length + chunk.length, 0);
  const pcm = new Float32Array(totalLength);
  let offset = 0;

  for (const chunk of chunks) {
    pcm.set(chunk, offset);
    offset += chunk.length;
  }

  return pcm;
}

export async function resamplePcm(
  pcm: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = SPEECH_SAMPLE_RATE,
) {
  if (sourceSampleRate === targetSampleRate || pcm.length === 0) return pcm;

  const frameCount = Math.ceil(
    (pcm.length * targetSampleRate) / sourceSampleRate,
  );
  const context = new OfflineAudioContext(1, frameCount, targetSampleRate);
  const input = context.createBuffer(1, pcm.length, sourceSampleRate);
  input.getChannelData(0).set(pcm);

  const source = context.createBufferSource();
  source.buffer = input;
  source.connect(context.destination);
  source.start();

  const output = await context.startRendering();
  return output.getChannelData(0).slice();
}