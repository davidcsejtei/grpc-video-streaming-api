import { Controller, Get } from '@nestjs/common';
import { GrpcMethod, GrpcStreamMethod } from '@nestjs/microservices';
import { Observable, Subject } from 'rxjs';
import * as fs from 'fs';
import * as path from 'path';

interface HellokaResponse {
  message: string;
}

interface VideoRequest {
  video_name: string;
}

interface VideoChunk {
  data: Buffer;
  chunk_index: number;
  total_chunks: number;
  is_last: boolean;
  content_type: string;
}

@Controller('helloka')
export class HellokaController {
  private readonly CHUNK_SIZE = 64 * 1024;

  @GrpcMethod('HellokaService', 'GetHelloka')
  getHelloka(): HellokaResponse {
    return { message: 'Helloka' };
  }

  @Get()
  getHellokaHttp(): HellokaResponse {
    return { message: 'Helloka' };
  }

  @GrpcStreamMethod('HellokaService', 'StreamVideo')
  StreamVideo(request: VideoRequest): Observable<VideoChunk> {
    const subject = new Subject<VideoChunk>();

    const videoPath = path.join(process.cwd(), 'videos', request.video_name);

    if (!fs.existsSync(videoPath)) {
      subject.error(new Error(`Video file not found: ${request.video_name}`));
      return subject.asObservable();
    }

    const stats = fs.statSync(videoPath);
    const fileSize = stats.size;
    const totalChunks = Math.ceil(fileSize / this.CHUNK_SIZE);

    const readStream = fs.createReadStream(videoPath, {
      highWaterMark: this.CHUNK_SIZE,
    });

    let chunkIndex = 0;

    readStream.on('data', (chunk: Buffer) => {
      const isLast = chunkIndex === totalChunks - 1;

      const videoChunk: VideoChunk = {
        data: chunk,
        chunk_index: chunkIndex,
        total_chunks: totalChunks,
        is_last: isLast,
        content_type: 'video/quicktime',
      };

      subject.next(videoChunk);
      chunkIndex++;
    });

    readStream.on('end', () => {
      subject.complete();
    });

    readStream.on('error', (error) => {
      subject.error(error);
    });

    return subject.asObservable();
  }
}
