import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HellokaController } from './helloka.controller';

@Module({
  imports: [],
  controllers: [AppController, HellokaController],
  providers: [AppService],
})
export class AppModule {}
