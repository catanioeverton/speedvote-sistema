import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Libera o frontend para fazer requisições sem erro de CORS
  app.enableCors();

  await app.listen(3000);
  console.log("🚀 Servidor NestJS Rodando na porta 3000!");
}
bootstrap();