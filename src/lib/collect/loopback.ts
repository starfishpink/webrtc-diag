import type { LoopbackResult } from '../normalize/types';

export interface LoopbackOptions {
  timeoutMs: number;
  /** Number of DataChannel round trips. */
  rttSamples?: number;
  /** Bytes pushed in the throughput phase. */
  payloadBytes?: number;
  signal?: AbortSignal;
}

const CHUNK_BYTES = 16 * 1024;
/** Keep at most this much queued in the SCTP send buffer. */
const BUFFER_HIGH_WATER = 1024 * 1024;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

/**
 * Connects two peer connections in the same page over a DataChannel and
 * measures round-trip time and throughput. The result is a browser-stack
 * baseline only; it says nothing about the network path between two devices.
 */
export function runLoopback(options: LoopbackOptions): Promise<LoopbackResult> {
  const startedAt = now();
  const samples = options.rttSamples ?? 10;
  const payloadBytes = options.payloadBytes ?? 512 * 1024;

  let pc1: RTCPeerConnection | null = null;
  let pc2: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let settled = false;

  return new Promise((resolve) => {
    const build = (partial: Partial<LoopbackResult>): LoopbackResult => ({
      ok: false,
      rttMs: null,
      messages: 0,
      bytes: 0,
      throughputMbps: null,
      error: null,
      durationMs: round(now() - startedAt),
      ...partial,
    });

    const finish = (partial: Partial<LoopbackResult>) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      try {
        channel?.close();
      } catch {
        /* already closed */
      }
      try {
        pc1?.close();
      } catch {
        /* already closed */
      }
      try {
        pc2?.close();
      } catch {
        /* already closed */
      }
      resolve(build(partial));
    };

    const onAbort = () => finish({ error: 'aborted' });
    if (options.signal?.aborted) {
      finish({ error: 'aborted' });
      return;
    }
    options.signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish({ error: 'timeout' }), options.timeoutMs);

    void (async () => {
      try {
        pc1 = new RTCPeerConnection({ iceServers: [] });
        pc2 = new RTCPeerConnection({ iceServers: [] });
        pc1.onicecandidate = (event) => {
          if (event.candidate) void pc2?.addIceCandidate(event.candidate).catch(() => undefined);
        };
        pc2.onicecandidate = (event) => {
          if (event.candidate) void pc1?.addIceCandidate(event.candidate).catch(() => undefined);
        };

        const dc = pc1.createDataChannel('loopback', { ordered: true });
        channel = dc;

        let receivedBytes = 0;
        pc2.ondatachannel = (event) => {
          const echo = event.channel;
          echo.onmessage = (message) => {
            const data: unknown = message.data;
            if (typeof data === 'string') {
              if (echo.readyState === 'open') echo.send(data);
              return;
            }
            if (data instanceof ArrayBuffer) {
              receivedBytes += data.byteLength;
            } else if (ArrayBuffer.isView(data)) {
              receivedBytes += data.byteLength;
            }
          };
        };

        const opened = new Promise<void>((resolveOpen, rejectOpen) => {
          dc.onopen = () => resolveOpen();
          dc.onerror = () => rejectOpen(new Error('data channel error'));
        });

        const offer = await pc1.createOffer();
        await pc1.setLocalDescription(offer);
        await pc2.setRemoteDescription(offer);
        const answer = await pc2.createAnswer();
        await pc2.setLocalDescription(answer);
        await pc1.setRemoteDescription(answer);
        await opened;

        if (settled) return;

        // --- round-trip time -------------------------------------------------
        const pending = new Map<string, { sentAt: number; resolve: (rtt: number) => void }>();
        dc.onmessage = (message) => {
          const token = typeof message.data === 'string' ? message.data : '';
          const entry = pending.get(token);
          if (!entry) return;
          pending.delete(token);
          entry.resolve(now() - entry.sentAt);
        };

        const rtts: number[] = [];
        for (let i = 0; i < samples; i += 1) {
          const token = `ping:${i}`;
          const rtt = await new Promise<number>((resolvePing, rejectPing) => {
            pending.set(token, { sentAt: now(), resolve: resolvePing });
            try {
              dc.send(token);
            } catch (error) {
              pending.delete(token);
              rejectPing(error);
            }
          });
          rtts.push(rtt);
          if (settled) return;
        }
        const meanRtt = rtts.reduce((sum, value) => sum + value, 0) / rtts.length;

        // --- throughput ------------------------------------------------------
        const chunk = new Uint8Array(CHUNK_BYTES);
        const sendStartedAt = now();
        let sent = 0;
        while (sent < payloadBytes) {
          if (settled) return;
          if (dc.bufferedAmount > BUFFER_HIGH_WATER) {
            await sleep(4);
            continue;
          }
          const size = Math.min(CHUNK_BYTES, payloadBytes - sent);
          dc.send(chunk.subarray(0, size));
          sent += size;
        }
        while (receivedBytes < payloadBytes) {
          if (settled) return;
          await sleep(4);
        }
        const elapsedMs = Math.max(now() - sendStartedAt, 1);
        const throughputMbps = (receivedBytes * 8) / 1e6 / (elapsedMs / 1000);

        finish({
          ok: true,
          rttMs: round(meanRtt),
          messages: rtts.length,
          bytes: receivedBytes,
          throughputMbps: round(throughputMbps),
        });
      } catch (error) {
        finish({ error: error instanceof Error ? error.message : String(error) });
      }
    })();
  });
}
