import { Controller, Get, Post, Body } from '@nestjs/common';
import { AuthService } from './app.service';

@Controller('auth') // O prefixo das rotas (ex: /auth/login)
export class AppController {
  constructor(private readonly authService: AuthService) { }

  @Post('login')
  async login(@Body() loginDto: any) {
    return this.authService.login(loginDto);
  }

  @Post('voto/criar')
  async criarVotacao(@Body() dados: any) {
    return this.authService.criarVotacao(dados);
  }

  @Get('votos/lista')
  async listarVotacoes() {
    return this.authService.listarVotacoes();
  }

  @Post('votar')
  async votar(@Body() body: any) {
    // Como você agora envia um Array de opções para múltipla escolha, deixamos o body genérico
    return this.authService.registrarVoto(body);
  }
}