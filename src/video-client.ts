import {
  ClientProxyFactory,
  Transport,
  ClientGrpc,
} from '@nestjs/microservices';
import { join } from 'path';
import * as fs from 'fs';
import { Observable } from 'rxjs';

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

interface HellokaService {
  streamVideo(request: VideoRequest): Observable<VideoChunk>;
}

export class VideoClient {
  private grpcClient: ClientGrpc;
  private hellokaService: HellokaService;

  constructor() {
    this.grpcClient = ClientProxyFactory.create({
      transport: Transport.GRPC,
      options: {
        package: 'helloka',
        protoPath: join(process.cwd(), 'src/proto/helloka.proto'),
        url: 'localhost:50051',
      },
    });
  }

  onModuleInit() {
    this.hellokaService =
      this.grpcClient.getService<HellokaService>('HellokaService');
  }

  async downloadVideo(videoName: string, outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalChunks = 0;

      const stream = this.hellokaService.streamVideo({ video_name: videoName });

      stream.subscribe({
        next: (chunk: VideoChunk) => {
          console.log(
            `Received chunk ${chunk.chunk_index + 1}/${chunk.total_chunks}`,
          );

          if (totalChunks === 0) {
            totalChunks = chunk.total_chunks;
            chunks.length = totalChunks;
          }

          chunks[chunk.chunk_index] = Buffer.from(chunk.data);

          if (chunk.is_last) {
            const completeVideo = Buffer.concat(chunks);
            fs.writeFileSync(outputPath, completeVideo);
            console.log(`Video saved to: ${outputPath}`);
            resolve();
          }
        },
        error: (error: Error) => {
          console.error('Error downloading video:', error);
          reject(error);
        },
        complete: () => {
          console.log('Video download completed');
        },
      });
    });
  }
}

// Usage example
async function main() {
  const client = new VideoClient();
  client.onModuleInit();

  try {
    await client.downloadVideo('01.mov', './downloaded_video.mov');
    console.log('Download successful!');
  } catch (error) {
    console.error('Download failed:', error);
  }
}

if (require.main === module) {
  void main();
}
