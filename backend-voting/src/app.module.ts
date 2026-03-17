import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AuthService } from './app.service';

@Module({
  imports: [], // Não tente importar módulos que não existem
  controllers: [AppController], // Conecta as rotas
  providers: [AuthService],     // Conecta a lógica e banco de dados
})
export class AppModule { }