import { Injectable } from '@nestjs/common';

@Injectable()
export class AuthService {

  async login(loginDto: any) {
    // AQUI ENTRARÁ SUA LÓGICA DE BANCO DE DADOS (bcrypt, jwt, etc)
    return { message: "Login recebido", dados: loginDto };
  }

  async criarVotacao(dados: any) {
    // AQUI ENTRARÁ O SEU INSERT NA TABELA votacoes
    return { message: "Votação criada", dados };
  }

  async listarVotacoes() {
    // AQUI ENTRARÁ O SEU SELECT DA LISTA DE URNAS
    return [];
  }

  async registrarVoto(body: any) {
    // AQUI ENTRARÁ O SEU LOOP DE MULTIPLA ESCOLHA
    return { message: "Voto registrado!", recebido: body };
  }
}