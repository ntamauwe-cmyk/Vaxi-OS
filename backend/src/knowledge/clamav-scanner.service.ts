import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { connect } from 'node:net';

@Injectable()
export class ClamAvScannerService {
  async ping(): Promise<void> {
    const host = process.env.CLAMAV_HOST;
    const port = Number(process.env.CLAMAV_PORT ?? 3310);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65_535) {
      throw new ServiceUnavailableException('VAXI malware scanning is not configured.');
    }
    await new Promise<void>((resolve, reject) => {
      const socket = connect({ host, port });
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(new ServiceUnavailableException('VAXI malware scanning is unavailable.'));
      };
      socket.setTimeout(3_000, fail);
      socket.on('error', fail);
      socket.on('connect', () => socket.write(Buffer.from('zPING\0', 'ascii')));
      socket.on('data', (data: Buffer) => {
        if (settled) return;
        settled = true;
        socket.end();
        if (data.toString('utf8').replace(/\0+$/g, '').trim() === 'PONG') resolve();
        else reject(new ServiceUnavailableException('VAXI malware scanner returned an invalid health response.'));
      });
    });
  }

  async scan(bytes: Buffer): Promise<{ clean: boolean; signatureVersion: string }> {
    const host = process.env.CLAMAV_HOST;
    const port = Number(process.env.CLAMAV_PORT ?? 3310);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65_535) {
      throw new ServiceUnavailableException('VAXI malware scanning is not configured.');
    }

    return new Promise((resolve, reject) => {
      const socket = connect({ host, port });
      const response: Buffer[] = [];
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(new ServiceUnavailableException('VAXI malware scanning is unavailable.'));
      };
      socket.setTimeout(15_000, fail);
      socket.on('error', fail);
      socket.on('data', (chunk: Buffer) => {
        response.push(chunk);
        const text = Buffer.concat(response).toString('utf8');
        if (!text.includes('\n')) return;
        if (settled) return;
        settled = true;
        socket.end();
        const result = text.replace(/\0+$/g, '').trim();
        if (/^stream: OK$/i.test(result)) {
          resolve({ clean: true, signatureVersion: 'clamd-stream' });
        } else if (/^stream: .+ FOUND$/i.test(result)) {
          resolve({ clean: false, signatureVersion: 'clamd-stream' });
        } else {
          reject(new ServiceUnavailableException('VAXI malware scanner returned an invalid result.'));
        }
      });
      socket.on('connect', () => {
        socket.write(Buffer.from('zINSTREAM\0', 'ascii'));
        const blockSize = 32 * 1024;
        for (let offset = 0; offset < bytes.length; offset += blockSize) {
          const block = bytes.subarray(offset, Math.min(offset + blockSize, bytes.length));
          const length = Buffer.alloc(4);
          length.writeUInt32BE(block.length);
          socket.write(length);
          socket.write(block);
        }
        socket.write(Buffer.alloc(4));
      });
    });
  }
}
