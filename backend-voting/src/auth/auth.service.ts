import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class AuthService {
    private votacoes: any[] = [];
    private proximoId = 1;

    // Adicionado método de login para resolver o erro no Controller
    async login(loginDto: any) {
        return { access_token: 'token_exemplo', user: { nome: 'Administrador' } };
    }

    async criarVotacao(dados: any) {
        const novaVotacao = {
            ...dados,
            id: this.proximoId++,
            totalVotos: 0,
            votosArray: Array(dados.perguntas[0].opcoes.length).fill(0),
        };
        this.votacoes.push(novaVotacao);
        return novaVotacao;
    }

    async listarVotacoes() {
        return this.votacoes;
    }

    async registrarVoto(votacaoId: number, opcaoIndex: number) {
        const v = this.votacoes.find((x) => x.id === Number(votacaoId));
        if (!v) throw new NotFoundException('Votação não encontrada');

        v.totalVotos += 1;
        v.votosArray[opcaoIndex] += 1;
        return v;
    }
}