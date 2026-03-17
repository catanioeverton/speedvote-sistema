import { Controller, Post, Body, Get } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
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
    async votar(@Body() body: { votacaoId: number; opcaoIndex: number }) {
        return this.authService.registrarVoto(body.votacaoId, body.opcaoIndex);
    }
}