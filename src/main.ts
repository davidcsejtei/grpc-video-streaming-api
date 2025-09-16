import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'helloka',
      protoPath: join(process.cwd(), 'src/proto/helloka.proto'),
      url: '0.0.0.0:50051',
    },
  });

  await app.startAllMicroservices();
  await app.listen(process.env.PORT ?? 3011);

  console.log('HTTP server running on http://localhost:3011');
  console.log('NestJS gRPC server running on 0.0.0.0:50051');
}
void bootstrap();
