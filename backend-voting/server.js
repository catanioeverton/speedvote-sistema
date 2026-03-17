import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import db from './db.js';
import cron from 'node-cron';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { google } from 'googleapis';

// Inicializa o app primeiro
const app = express();
app.use(cors());
app.use(express.json());

// ---------------------------------------------------------
// 🛠️ CÓDIGO A: CONFIGURAÇÃO DO DISPARADOR DE E-MAIL
// ---------------------------------------------------------


// ---------------------------------------------------------
// 🛠️ CONFIGURAÇÃO DO DISPARADOR DE E-MAIL (TITAN MAIL)
// ---------------------------------------------------------
const transporter = nodemailer.createTransport({
    host: "mail.speedvote.com.br", // Endereço padrão para quem usa Roundcube/cPanel
    port: 465, // Porta segura padrão para SSL
    secure: true, // true porque estamos usando a porta 465
    auth: {
        user: "cadastro@speedvote.com.br",
        pass: "cadastro2026"
    },
    tls: {
        // Ignora erros de certificado caso a hospedagem ainda não tenha propagado o SSL do mail.
        rejectUnauthorized: false
    }
});

// ---------------------------------------------------------
// 🛠️ CONFIGURAÇÃO DO GOOGLE MEET (CALENDAR API)
// ---------------------------------------------------------
const CALENDAR_ID = 'everton@firstinvestiment.com';

const calendarAuth = new google.auth.GoogleAuth({
    keyFile: './google-credentials.json',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
    clientOptions: {
        subject: CALENDAR_ID // 👈 É AQUI QUE ACONTECE A MÁGICA DA DELEGAÇÃO DO WORKSPACE
    }
});

const calendar = google.calendar({ version: 'v3', auth: calendarAuth });

// TESTE DE CONEXÃO (Para ver no terminal)
transporter.verify((error, success) => {
    if (error) {
        console.log("❌ Erro no SMTP:", error.message);
    } else {
        console.log("🚀 CARTÃO DE EMBARQUE OK: O servidor de e-mail SpeedVote está pronto!");
    }
});



// --- CONFIGURAÇÃO DO MULTER (LOGOS) ---

// 1. Cria a pasta 'uploads/logos' se ela não existir
const dir = './uploads/logos';
if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
}

// 2. Configura como o arquivo será salvo
const storage = multer.diskStorage({
    destination: (req, file, cb) => { cb(null, dir); },
    filename: (req, file, cb) => {
        // Salva com o ID da empresa para não duplicar (ex: logo_10.png)
        const empresaId = req.params.id;
        const ext = path.extname(file.originalname);
        cb(null, `logo_${empresaId}${ext}`);
    }
});

// 3. Travas de Segurança (Tamanho: 2MB e Tipo: Imagens)
const upload = multer({
    storage: storage,
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (extname && mimetype) {
            return cb(null, true);
        }
        cb(new Error("Apenas imagens (jpg, png, webp) são permitidas!"));
    }
});

// 4. Torna a pasta acessível via URL (IMPORTANTE)
app.use('/logos', express.static('uploads/logos'));

// --- CONFIGURAÇÃO DO MULTER (EDITAIS PDF) ---
const dirEditais = './uploads/editais';
if (!fs.existsSync(dirEditais)) fs.mkdirSync(dirEditais, { recursive: true });

const storageEdital = multer.diskStorage({
    destination: (req, file, cb) => cb(null, dirEditais),
    filename: (req, file, cb) => {
        const votacaoId = req.params.id;
        cb(null, `edital_${votacaoId}_${Date.now()}.pdf`);
    }
});

const uploadEdital = multer({
    storage: storageEdital,
    limits: { fileSize: 10 * 1024 * 1024 }, // Limite de 10MB para o PDF
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') return cb(null, true);
        cb(new Error("Apenas arquivos PDF são permitidos para o edital!"));
    }
});

// Torna a pasta acessível para os moradores baixarem
app.use('/editais', express.static('uploads/editais'));


const JWT_SECRET = 'segredo_super_secreto_da_urna_123';

(async () => {
    try {
        // 🛠️ Garante colunas na tabela VOTACÕES
        await db.query(`ALTER TABLE votacoes ADD COLUMN IF NOT EXISTS edital_url TEXT;`);
        await db.query(`ALTER TABLE votacoes ADD COLUMN IF NOT EXISTS meet_url TEXT;`);
        await db.query(`ALTER TABLE votacoes ADD COLUMN IF NOT EXISTS casas_decimais INTEGER DEFAULT 4;`);

        // 🛠️ NOVO: Garante colunas na tabela PERGUNTAS (Essencial para as pautas aparecerem)
        await db.query(`ALTER TABLE perguntas ADD COLUMN IF NOT EXISTS voto_direto BOOLEAN DEFAULT FALSE;`);
        await db.query(`ALTER TABLE perguntas ADD COLUMN IF NOT EXISTS multipla_escolha BOOLEAN DEFAULT FALSE;`);
        await db.query(`ALTER TABLE perguntas ADD COLUMN IF NOT EXISTS max_escolhas INTEGER DEFAULT 1;`);
        await db.query(`ALTER TABLE perguntas ADD COLUMN IF NOT EXISTS tipo_calculo TEXT DEFAULT 'unidade';`);
        await db.query(`ALTER TABLE perguntas ADD COLUMN IF NOT EXISTS casas_decimais INTEGER DEFAULT 4;`);

        // Seed do Admin Master
        const adminRes = await db.query("SELECT id FROM usuarios WHERE username = $1", ['admin']);
        if (adminRes.rows.length === 0) {
            const hash = await bcrypt.hash('Mudar@1234', 10);
            await db.query("INSERT INTO usuarios (empresa_id, nome, email, senha, tipo, username) VALUES (NULL, $1, $2, $3, 'super_admin', 'admin')", ['Super Admin', 'admin@admin.com', hash]);
        }
        console.log("✅ Banco de dados sincronizado e pronto!");
    } catch (err) { console.error("❌ Erro no Seed de tabelas:", err); }
})();
// --- MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

async function buscarVotacaoCompleta(idVotacao) {
    const vRes = await db.query(`
        SELECT v.*, e.nome as empresa_nome, e.logo_url 
        FROM votacoes v 
        LEFT JOIN empresas e ON v.empresa_id = e.id 
        WHERE v.id = $1
    `, [idVotacao]);

    if (vRes.rows.length === 0) return null;
    const v = vRes.rows[0];

    const logadosRes = await db.query(
        "SELECT COUNT(*) FROM usuarios WHERE empresa_id = $1 AND tipo = 'votante' AND ultima_atividade > NOW() - INTERVAL '30 seconds'",
        [v.empresa_id]
    );

    const baseLegalRes = await db.query(`
        SELECT id, fracao FROM usuarios WHERE empresa_id = $1 AND tipo != 'super_admin'
    `, [v.empresa_id]);

    let totalUnidades = baseLegalRes.rows.length;
    let totalFracoes = 0;
    baseLegalRes.rows.forEach(u => {
        if (u.fracao) {
            let valNum = parseFloat(String(u.fracao).trim().replace(',', '.'));
            if (!isNaN(valNum)) totalFracoes += valNum;
        }
    });

    // 🛠️ ATUALIZADO: Adicionado voto_direto no SELECT abaixo
    const pergRes = await db.query(
        "SELECT id, texto, status, multipla_escolha, max_escolhas, liberar_pizza, liberar_vertical, liberar_horizontal, liberar_mapa, exibir_51, exibir_2_3, voto_direto FROM perguntas WHERE votacao_id = $1 ORDER BY ordem ASC",
        [v.id]
    );
    const perguntasProcessadas = await Promise.all(pergRes.rows.map(async (row) => {
        const opcRes = await db.query("SELECT id, texto, cor FROM opcoes WHERE pergunta_id = $1 ORDER BY ordem ASC", [row.id]);
        const opcoesComVotos = await Promise.all(opcRes.rows.map(async (o) => {
            const sumRes = await db.query("SELECT SUM(valor_computado) as total FROM votos WHERE opcao_id = $1", [o.id]);
            const countRes = await db.query("SELECT COUNT(*) as qtd FROM votos WHERE opcao_id = $1", [o.id]);
            return {
                id: o.id, texto: o.texto, cor: o.cor,
                votos: Number(sumRes.rows[0].total || 0),
                qtd_votos: Number(countRes.rows[0].qtd || 0)
            };
        }));

        return {
            id: row.id,
            texto: row.texto,
            status: row.status,
            multipla_escolha: Boolean(row.multipla_escolha),
            max_escolhas: parseInt(row.max_escolhas || 1, 10),
            liberar_pizza: Boolean(row.liberar_pizza),
            liberar_vertical: Boolean(row.liberar_vertical),
            liberar_horizontal: Boolean(row.liberar_horizontal),
            liberar_mapa: Boolean(row.liberar_mapa),
            exibir_51: Boolean(row.exibir_51),
            exibir_2_3: Boolean(row.exibir_2_3),
            // 🛠️ ATUALIZADO: Enviando para o frontend
            voto_direto: Boolean(row.voto_direto),
            opcoes: opcoesComVotos
        };
    }));

    return {
        ...v,
        total_logados: parseInt(logadosRes.rows[0].count || 0, 10),
        base_unidades: totalUnidades,
        base_fracoes: totalFracoes,
        perguntas: perguntasProcessadas
    };
}
// Função para gerar e salvar códigos de autenticidade em lote
async function gerarCodigosEncerramento(votacaoId) {
    try {
        // 1. Busca todos os usuários que votaram nesta votação e ainda não têm código
        const votantes = await db.query(
            `SELECT DISTINCT usuario_id FROM votos WHERE votacao_id = $1
             EXCEPT
             SELECT usuario_id FROM comprovantes WHERE votacao_id = $1`,
            [votacaoId]
        );

        for (const row of votantes.rows) {
            // Gera um código aleatório de 12 caracteres (Ex: 8X2K-L9P1-QW34)
            const novoCodigo = crypto.randomBytes(6).toString('hex').toUpperCase();

            await db.query(
                "INSERT INTO comprovantes (votacao_id, usuario_id, codigo_autenticidade) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                [votacaoId, row.usuario_id, novoCodigo]
            );
        }
        console.log(`[AUDITORIA] Códigos de autenticidade gerados para a votação ${votacaoId}`);
    } catch (err) {
        console.error("Erro ao gerar códigos de encerramento:", err);
    }
}

const registrarLog = async (req, usuarioId, empresaId, acao, detalhes) => {
    try {
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const userAgent = req.headers['user-agent'];

        // 🛡️ TRAVA ANTI-DUPLICIDADE DE LOGS (Filtro de 2 segundos)
        // Verifica se o mesmo usuário acabou de realizar a exata mesma ação.
        const checkDuplicado = await db.query(
            `SELECT id FROM audit_logs 
             WHERE usuario_id IS NOT DISTINCT FROM $1 
               AND acao = $2 
               AND detalhes = $3 
               AND created_at > NOW() - INTERVAL '2 seconds'`,
            [usuarioId, acao, detalhes]
        );

        // Se encontrou um log idêntico no último segundo, ignora para não poluir a tela
        if (checkDuplicado.rows.length > 0) {
            return;
        }

        // Se for uma ação nova e limpa, insere no banco
        await db.query(
            `INSERT INTO audit_logs (usuario_id, empresa_id, acao, detalhes, ip_address, user_agent) 
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [usuarioId, empresaId, acao, detalhes, ip, userAgent]
        );
    } catch (err) {
        console.error("Erro ao gravar log de auditoria:", err);
    }
};

cron.schedule('* * * * *', async () => {
    const agora = new Date();
    try {
        // --- 1. LIMPEZA DE USUÁRIOS FANTASMAS ---
        const fantasmas = await db.query(`
            SELECT id, empresa_id, username 
            FROM usuarios 
            WHERE ultima_atividade < NOW() - INTERVAL '45 seconds' 
            AND ultima_atividade > '2005-01-01 00:00:00'
        `);

        for (const u of fantasmas.rows) {
            await db.query("UPDATE usuarios SET ultima_atividade = '2000-01-01 00:00:00' WHERE id = $1", [u.id]);
            await registrarLog(
                { headers: { 'user-agent': 'Varredor Automático' }, socket: { remoteAddress: 'SISTEMA' } },
                u.id,
                u.empresa_id,
                'LOGOUT',
                `Sistema detectou saída (Aba fechada).`
            );
        }

        // --- 2. ATIVAÇÃO AUTOMÁTICA DE URNAS ---
        const urnasAtivadas = await db.query(
            `UPDATE votacoes 
             SET status = 'ativa' 
             WHERE status = 'pendente' 
             AND data_inicio <= NOW() 
             RETURNING id, titulo, empresa_id`
        );

        for (const v of urnasAtivadas.rows) {
            await registrarLog(
                { headers: { 'user-agent': 'Serviço Agendado' }, socket: { remoteAddress: 'SISTEMA' } },
                null,
                v.empresa_id,
                'SISTEMA_ATIVA_VOTACAO',
                `A votação '${v.titulo}' foi iniciada automaticamente pelo horário programado.`
            );
            console.log(`[SISTEMA] Urna ${v.id} ativada automaticamente.`);
        }

        // --- 3. ENCERRAMENTO AUTOMÁTICO DE URNAS ---
        const paraEncerrar = await db.query(
            `SELECT id, titulo, empresa_id FROM votacoes 
             WHERE data_fIM <= $1 AND status = 'ativa'`,
            [agora]
        );

        for (const v of paraEncerrar.rows) {
            await db.query(`
                INSERT INTO historico_votos (votacao_id, pergunta_id, opcao_id, usuario_id, nome_votante, login_votante, unidade_votante, bloco_votante, peso_voto, texto_pergunta, texto_opcao, data_voto_original)
                SELECT v.votacao_id, v.pergunta_id, v.opcao_id, v.usuario_id, u.nome, u.username, u.unidade, u.bloco, v.valor_computado, p.texto, o.texto, v.created_at
                FROM votos v
                JOIN usuarios u ON v.usuario_id = u.id
                JOIN perguntas p ON v.pergunta_id = p.id
                JOIN opcoes o ON v.opcao_id = o.id
                WHERE v.votacao_id = $1
            `, [v.id]);

            await db.query("UPDATE votacoes SET status = 'encerrada' WHERE id = $1", [v.id]);
            await db.query("UPDATE perguntas SET status = 'encerrada' WHERE votacao_id = $1", [v.id]);
            await gerarCodigosEncerramento(v.id);

            await registrarLog(
                { headers: { 'user-agent': 'Sistema Automático' }, socket: { remoteAddress: 'SISTEMA' } },
                null,
                v.empresa_id,
                'SISTEMA_ENCERRA_VOTACAO',
                `Votação '${v.titulo}' encerrada automaticamente.`
            );
        }

        // --- 🛠️ 4. NOVO: ROBÔ CARTEIRO (DISPARO DE E-MAILS AGENDADOS) ---
        // Busca e-mails que o status é pendente e que a hora de enviar já chegou ou passou
        const emailsParaEnviar = await db.query(
            "SELECT * FROM fila_emails WHERE status = 'pendente' AND data_agendada <= NOW() LIMIT 10"
        );

        for (const email of emailsParaEnviar.rows) {
            try {
                // Tenta enviar o e-mail usando o transporter (Código A)
                await transporter.sendMail({
                    from: '"SpeedVote Online" <cadastro@speedvote.com.br>',
                    to: email.destinatario_email,
                    subject: email.assunto,
                    html: email.corpo_html
                });

                // Se deu certo, deletamos da fila por segurança (contém senha aberta)
                await db.query("DELETE FROM fila_emails WHERE id = $1", [email.id]);
                console.log(`[E-MAIL] ✅ Enviado com sucesso para: ${email.destinatario_email}`);

            } catch (err) {
                console.error(`[E-MAIL] ❌ Erro ao disparar para ${email.destinatario_email}:`, err.message);
                // Marca como erro para não ficar tentando infinitamente se o e-mail for inválido
                await db.query("UPDATE fila_emails SET status = 'erro' WHERE id = $1", [email.id]);
            }
        }

    } catch (err) {
        console.error("Erro no Cron Job:", err);
    }
});

// --- ROTAS ---
// --- LOGOUT EXPLÍCITO (Quando o usuário clica no botão "Sair") ---
app.post('/auth/usuarios/logout', authenticateToken, async (req, res) => {
    try {
        // 1. Zera a atividade do usuário para tirar ele da contagem online
        await db.query("UPDATE usuarios SET ultima_atividade = '2000-01-01 00:00:00' WHERE id = $1", [req.user.id]);

        // 2. Grava na auditoria usando a sua função oficial (corrigido)
        await registrarLog(req, req.user.id, req.user.empresa_id, 'LOGOUT', 'Usuário saiu do sistema');

        res.json({ message: "Logout realizado com sucesso" });
    } catch (e) {
        console.error("Erro no logout:", e);
        res.status(500).json({ error: "Erro ao processar logout" });
    }
});

// --- LOGOUT POR FECHAMENTO DE ABA (Beacon API) ---

app.post('/auth/usuarios/beacon-logout', async (req, res) => {
    const token = req.query.token || req.body?.token;

    if (!token) return res.status(400).end();

    // Decodifica o token manualmente
    jwt.verify(token, JWT_SECRET, async (err, user) => {
        if (err) return res.status(403).end();

        try {
            // 👇 TRAVA DE SEGURANÇA: Verifica se o usuário não foi apagado do banco
            const checkUser = await db.query("SELECT id FROM usuarios WHERE id = $1", [user.id]);

            // Só executa o logout no banco se o usuário ainda existir lá dentro
            if (checkUser.rows.length > 0) {
                // 1. Zera a atividade
                await db.query("UPDATE usuarios SET ultima_atividade = '2000-01-01 00:00:00' WHERE id = $1", [user.id]);

                // 2. Grava na auditoria usando a função oficial
                await registrarLog(req, user.id, user.empresa_id, 'LOGOUT', 'Usuário fechou o navegador');
            }
            // 👆 FIM DA TRAVA

            res.status(200).end();
        } catch (e) {
            console.error("Erro no Beacon de logout:", e);
            res.status(500).end();
        }
    });
});

app.post('/auth/usuarios/heartbeat', authenticateToken, async (req, res) => {
    try {
        await db.query("UPDATE usuarios SET ultima_atividade = NOW() WHERE id = $1", [req.user.id]);
        res.sendStatus(200);
    } catch (e) {
        res.sendStatus(500);
    }
});

app.post('/auth/login', async (req, res) => {
    const { identificador, password } = req.body;
    try {
        const result = await db.query('SELECT * FROM usuarios WHERE email = $1 OR username = $1', [identificador]);
        const user = result.rows[0];

        if (user && await bcrypt.compare(password, user.senha)) {
            const token = jwt.sign({ id: user.id, empresa_id: user.empresa_id, tipo: user.tipo }, JWT_SECRET, { expiresIn: '24h' });
            await registrarLog(req, user.id, user.empresa_id, 'LOGIN', `Usuário ${user.username} acessou o sistema.`);
            res.json({ user: { id: user.id, nome: user.nome, email: user.email, username: user.username, tipo: user.tipo, empresa_id: user.empresa_id }, token });
        } else { res.status(401).json({ error: "Credenciais inválidas" }); }
    } catch (e) { res.status(500).json({ error: "Erro interno" }); }
});

app.post('/auth/signup', authenticateToken, async (req, res) => {
    const { nome, username, email, password, empresaId, tipo, peso, fracao } = req.body;

    let targetEmpresa = req.user.empresa_id;
    let targetTipo = tipo || 'votante';

    if (req.user.tipo === 'super_admin') {
        if (tipo === 'super_admin') {
            targetEmpresa = null;
        } else {
            if (!empresaId) return res.status(400).json({ error: "Selecione uma empresa para este usuário." });
            targetEmpresa = empresaId;
        }
    }

    // Se o e-mail vier vazio, transformamos em nulo para o banco de dados ignorar a checagem
    const targetEmail = (email && String(email).trim() !== "") ? email : null;

    try {
        // Agora só checa o e-mail se ele realmente existir (não for nulo)
        const check = await db.query(
            "SELECT id FROM usuarios WHERE username = $1 OR (email IS NOT NULL AND email = $2)",
            [username, targetEmail]
        );
        if (check.rows.length > 0) return res.status(400).json({ error: "Email ou Usuário já existe." });

        const hash = await bcrypt.hash(password, 10);

        await db.query(
            "INSERT INTO usuarios (empresa_id, nome, email, username, senha, tipo, peso, fracao) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
            [targetEmpresa, nome, targetEmail, username, hash, targetTipo, peso || 1, fracao || 0]
        );
        res.status(201).json({ message: "OK" });
    } catch (e) {
        console.error("Erro no signup:", e);
        res.status(400).json({ error: "Erro ao criar usuário" });
    }
});

app.get('/auth/auditoria', authenticateToken, async (req, res) => {
    try {
        let query = "";
        let params = [];
        const empresaFiltro = req.user.tipo !== 'super_admin' ? "WHERE empresa_id = $1" : "";
        if (req.user.tipo !== 'super_admin') params.push(req.user.empresa_id);

        query = `
            SELECT 
                l.created_at, 
                u.nome as usuario_nome, 
                e.nome as empresa_nome, 
                l.acao, 
                l.detalhes, 
                l.ip_address,
                NULL as unidade,
                NULL as bloco
            FROM audit_logs l
            LEFT JOIN usuarios u ON l.usuario_id = u.id
            LEFT JOIN empresas e ON l.empresa_id = e.id
            ${empresaFiltro}
            UNION ALL
            SELECT 
                h.congelado_em as created_at,
                h.nome_votante as usuario_nome,
                (SELECT nome FROM empresas WHERE id = v.empresa_id) as empresa_nome,
                'HISTORICO_VOTO' as acao,
                'Votou em: ' || h.texto_opcao || ' (Pauta: ' || h.texto_pergunta || ')' as detalhes,
                'SNAPSHOT' as ip_address,
                h.unidade_votante as unidade,
                h.bloco_votante as bloco
            FROM historico_votos h
            JOIN votacoes v ON h.votacao_id = v.id
            ${req.user.tipo !== 'super_admin' ? "WHERE v.empresa_id = $1" : ""}
            ORDER BY created_at DESC LIMIT 300
        `;

        const result = await db.query(query, params);
        res.json(result.rows);
    } catch (e) {
        console.error("Erro na auditoria:", e);
        res.status(500).json({ error: "Erro ao buscar logs" });
    }
});

app.put('/auth/usuarios/:id', authenticateToken, async (req, res) => {

    const { nome, username, email, password, empresaId, tipo, peso, fracao } = req.body;
    const id = req.params.id;

    // 👇 NOVA TRAVA DE SEGURANÇA ROBUSTA (Substitui o id === 1)
    const userAlvo = await db.query("SELECT username FROM usuarios WHERE id = $1", [id]);
    const donoDaSessao = await db.query("SELECT username FROM usuarios WHERE id = $1", [req.user.id]);

    if (userAlvo.rows.length > 0 && userAlvo.rows[0].username === 'admin') {
        if (donoDaSessao.rows[0].username !== 'admin') {
            return res.status(403).json({ error: "Ação Proibida: Você não tem permissão para alterar o Administrador Mestre." });
        }
    }
    // 👆 FIM DA TRAVA

    // Transforma e-mail vazio em nulo
    const targetEmail = (email && String(email).trim() !== "") ? email : null;

    try {
        let targetEmpresa = req.user.tipo === 'super_admin' ? empresaId : req.user.empresa_id;
        let targetTipo = req.user.tipo === 'super_admin' ? tipo : 'votante';
        if (targetTipo === 'super_admin') targetEmpresa = null;

        const queryBase = password && password.trim() !== ""
            ? "UPDATE usuarios SET nome=$1, email=$2, username=$3, senha=$4, empresa_id=$5, tipo=$6, peso=$7, fracao=$8 WHERE id=$9"
            : "UPDATE usuarios SET nome=$1, email=$2, username=$3, empresa_id=$4, tipo=$5, peso=$6, fracao=$7 WHERE id=$8";

        const hash = password && password.trim() !== "" ? await bcrypt.hash(password, 10) : null;

        const params = password && password.trim() !== ""
            ? [nome, targetEmail, username, hash, targetEmpresa, targetTipo, peso, fracao, id]
            : [nome, targetEmail, username, targetEmpresa, targetTipo, peso, fracao, id];

        await db.query(queryBase, params);
        res.json({ message: "Usuário atualizado!" });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Erro ao atualizar." });
    }
});

app.get('/auth/usuarios/lista', authenticateToken, async (req, res) => {
    if (req.user.tipo === 'votante') return res.status(403).json({ error: "Acesso negado. Moradores não listam usuários." });

    try {
        if (req.user.tipo === 'super_admin') {
            const r = await db.query(`
                SELECT u.id, u.nome, u.email, u.username, u.tipo, u.empresa_id, u.peso, u.fracao, e.nome as empresa_nome 
                FROM usuarios u 
                LEFT JOIN empresas e ON u.empresa_id = e.id
                ORDER BY u.id DESC
            `);
            res.json(r.rows);
        } else {
            const r = await db.query('SELECT id, nome, email, username, tipo, empresa_id, peso, fracao FROM usuarios WHERE empresa_id = $1 ORDER BY id DESC', [req.user.empresa_id]);
            res.json(r.rows);
        }
    } catch (e) { res.status(500).json({ error: "Erro ao listar" }); }
});
app.delete('/auth/usuarios/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;

    // 👇 NOVA TRAVA DE SEGURANÇA ROBUSTA (Substitui o id === 1)
    const userAlvo = await db.query("SELECT username FROM usuarios WHERE id = $1", [id]);

    if (userAlvo.rows.length > 0 && userAlvo.rows[0].username === 'admin') {
        return res.status(403).json({ error: "Ação Proibida: Este administrador é protegido pelo sistema e não pode ser excluído." });
    }
    // 👆 FIM DA TRAVA

    if (req.user.tipo === 'votante') {
        return res.status(403).json({ error: "Permissão negada. Apenas administradores podem excluir usuários." });
    }

    const client = await db.connect();

    try {
        await client.query('BEGIN'); // Inicia a transação segura

        // 1. Limpa o histórico de auditoria vinculado a este usuário para não dar erro
        await client.query('DELETE FROM audit_logs WHERE usuario_id = $1', [id]);

        // 2. Limpa os votos dele (se houver)
        await client.query('DELETE FROM votos WHERE usuario_id = $1', [id]);

        // 3. Agora sim, apaga o usuário
        if (req.user.tipo === 'super_admin') {
            await client.query('DELETE FROM usuarios WHERE id = $1', [id]);
        } else {
            await client.query('DELETE FROM usuarios WHERE id = $1 AND empresa_id = $2', [id, req.user.empresa_id]);
        }

        await client.query('COMMIT');
        res.json({ message: "Usuário excluído!" });
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Erro ao excluir usuário:", e);
        res.status(500).json({ error: "Erro interno ao excluir." });
    } finally {
        client.release();
    }
});
app.get('/auth/empresas', authenticateToken, async (req, res) => {
    try {
        if (req.user.tipo === 'super_admin') {
            const r = await db.query("SELECT * FROM empresas ORDER BY id ASC");
            res.json(r.rows);
        } else {
            const r = await db.query("SELECT * FROM empresas WHERE id = $1", [req.user.empresa_id]);
            res.json(r.rows);
        }
    } catch (e) { res.status(500).json({ error: "Erro ao listar empresas" }); }
});

app.post('/auth/empresas', authenticateToken, async (req, res) => {
    if (req.user.tipo === 'votante') return res.status(403).json({ error: "Acesso negado." });
    if (req.user.tipo !== 'super_admin') return res.status(403).json({ error: "Apenas Super Admin cria empresas" });

    const { nome, cnpj } = req.body;
    try {
        await db.query("INSERT INTO empresas (nome, cnpj) VALUES ($1, $2)", [nome, cnpj]);

        // ---> ESSA É A LINHA NOVA QUE GERA O LOG <---
        await registrarLog(req, req.user.id, null, 'CRIAR_EMPRESA', `Cadastrou o condomínio/empresa: ${nome}`);

        res.json({ message: "Empresa criada!" });
    } catch (e) {
        res.status(500).json({ error: "Erro ao criar empresa" });
    }
});

app.delete('/auth/empresas/:id', authenticateToken, async (req, res) => {
    if (req.user.tipo !== 'super_admin') return res.status(403).json({ error: "Sem permissão" });
    const id = req.params.id;
    if (String(id) === String(req.user.empresa_id)) {
        return res.status(400).json({ error: "Não pode excluir a própria empresa." });
    }

    const client = await db.connect();
    try {
        await client.query('BEGIN');

        // 1. Busca o nome da empresa ANTES de apagar, para podermos usar no log
        const empresaRes = await client.query("SELECT nome FROM empresas WHERE id = $1", [id]);
        const nomeEmpresa = empresaRes.rows.length > 0 ? empresaRes.rows[0].nome : `ID ${id}`;

        // Limpa todas as dependências...
        await client.query("DELETE FROM audit_logs WHERE empresa_id = $1", [id]);
        await client.query(`DELETE FROM votos WHERE votacao_id IN (SELECT id FROM votacoes WHERE empresa_id = $1)`, [id]);
        await client.query(`DELETE FROM opcoes WHERE pergunta_id IN (SELECT id FROM perguntas WHERE votacao_id IN (SELECT id FROM votacoes WHERE empresa_id = $1))`, [id]);
        await client.query(`DELETE FROM perguntas WHERE votacao_id IN (SELECT id FROM votacoes WHERE empresa_id = $1)`, [id]);
        await client.query("DELETE FROM votacoes WHERE empresa_id = $1", [id]);
        await client.query("DELETE FROM usuarios WHERE empresa_id = $1", [id]);
        await client.query("DELETE FROM empresas WHERE id = $1", [id]);

        // 2. Registra o log GLOBALMENTE (passando null no lugar do ID da empresa) para ele não ser apagado
        await registrarLog(req, req.user.id, null, 'EXCLUIR_EMPRESA', `Excluiu o condomínio/empresa e todos os seus dados: ${nomeEmpresa}`);

        await client.query('COMMIT');
        res.json({ message: "Empresa e todos os dados vinculados excluídos com sucesso!" });
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("ERRO AO EXCLUIR EMPRESA:", e.message);
        res.status(500).json({ error: "Erro interno ao excluir." });
    } finally {
        client.release();
    }
});

app.post('/auth/empresas/:id/logo', authenticateToken, upload.single('logo'), async (req, res) => {
    if (req.user.tipo === 'votante') return res.status(403).json({ error: "Acesso negado." });

    const { id } = req.params;

    if (!req.file) {
        return res.status(400).json({ error: "Nenhum arquivo enviado." });
    }

    // URL que o React vai usar para exibir a imagem
    const logoUrl = `http://localhost:3000/logos/${req.file.filename}?t=${Date.now()}`;

    try {
        await db.query("UPDATE empresas SET logo_url = $1 WHERE id = $2", [logoUrl, id]);
        res.json({ message: "Logo atualizada com sucesso!", logo_url: logoUrl });
    } catch (e) {
        console.error("Erro ao salvar logo no banco:", e);
        res.status(500).json({ error: "Erro ao salvar no banco de dados." });
    }
});

app.post('/auth/chat/enviar', authenticateToken, async (req, res) => {
    const { votacaoId, texto } = req.body;
    const { id: usuarioId, empresa_id: empresaId } = req.user;

    try {
        await db.query(
            "INSERT INTO mensagens_chat (votacao_id, usuario_id, empresa_id, texto) VALUES ($1, $2, $3, $4)",
            [votacaoId, usuarioId, empresaId, texto]
        );
        res.json({ message: "Enviado" });
    } catch (e) {
        res.status(500).json({ error: "Erro ao enviar mensagem" });
    }
});

// --- BUSCAR MENSAGENS (COM FILTRO DE SEGURANÇA) ---
app.get('/auth/chat/:votacaoId', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;
    const { empresa_id: userEmpresaId, tipo } = req.user;

    try {
        // Trava de segurança: Morador só vê se a votação for da empresa dele
        const vCheck = await db.query("SELECT empresa_id FROM votacoes WHERE id = $1", [votacaoId]);
        if (tipo === 'votante' && vCheck.rows[0]?.empresa_id !== userEmpresaId) {
            return res.status(403).json({ error: "Acesso negado" });
        }

        const msgs = await db.query(`
            SELECT m.*, u.nome as usuario_nome, u.tipo as usuario_tipo
            FROM mensagens_chat m
            JOIN usuarios u ON m.usuario_id = u.id
            WHERE m.votacao_id = $1
            ORDER BY m.created_at ASC
        `, [votacaoId]);

        res.json(msgs.rows);
    } catch (e) {
        res.status(500).json({ error: "Erro ao carregar chat" });
    }
});

app.post('/auth/votos/:id/edital', authenticateToken, uploadEdital.single('edital'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Nenhum arquivo enviado." });
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const editalUrl = `${baseUrl}/editais/${req.file.filename}`;
    try {
        await db.query("UPDATE votacoes SET edital_url = $1 WHERE id = $2", [editalUrl, req.params.id]);
        res.json({ message: "Edital anexado com sucesso!", edital_url: editalUrl });
    } catch (e) {
        console.error("Erro ao salvar edital:", e);
        res.status(500).json({ error: "Erro ao salvar no banco de dados." });
    }
});

app.delete('/auth/empresas/:id/limpar-moradores', authenticateToken, async (req, res) => {
    const { id } = req.params;
    if (req.user.tipo === 'votante') {
        return res.status(403).json({ error: "Acesso negado." });
    }

    const client = await db.connect();
    try {
        await client.query('BEGIN');
        await client.query(`DELETE FROM votos WHERE votacao_id IN (SELECT id FROM votacoes WHERE empresa_id = $1)`, [id]);
        await client.query(`DELETE FROM audit_logs WHERE usuario_id IN (SELECT id FROM usuarios WHERE empresa_id = $1 AND tipo = 'votante')`, [id]);
        const result = await client.query("DELETE FROM usuarios WHERE empresa_id = $1 AND tipo = 'votante'", [id]);
        await client.query('COMMIT');
        await registrarLog(req, req.user.id, req.user.empresa_id, 'LIMPAR_MORADORES', `Removidos ${result.rowCount} moradores e seus históricos da empresa ID ${id}`);
        res.json({ message: `${result.rowCount} moradores removidos com sucesso.` });
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("ERRO CRÍTICO NA LIMPEZA:", e.message);
        res.status(500).json({ error: "Erro de integridade." });
    } finally {
        client.release();
    }
});

app.get('/auth/votos/lista', authenticateToken, async (req, res) => {
    try {
        // 1. ATUALIZA PARA ATIVA USANDO O RELÓGIO DO BANCO (NOW())
        const ativadas = await db.query(
            `UPDATE votacoes 
             SET status = 'ativa' 
             WHERE status = 'pendente' 
             AND data_inicio <= NOW() 
             RETURNING id, titulo, empresa_id`
        );

        // 2. GERA LOG DE INÍCIO AUTOMÁTICO
        for (const v of ativadas.rows) {
            await registrarLog(
                req, // Passamos o req original para pegar IP e User-Agent reais
                null,
                v.empresa_id,
                'SISTEMA_ATIVA_VOTACAO',
                `A votação '${v.titulo}' foi iniciada automaticamente pelo horário programado.`
            );
        }

        // 3. ATUALIZA PARA ENCERRADA USANDO O RELÓGIO DO BANCO (NOW())
        const expiradas = await db.query(
            `UPDATE votacoes 
             SET status = 'encerrada' 
             WHERE status = 'ativa' 
             AND data_fim IS NOT NULL 
             AND data_fim <= NOW() 
             RETURNING id, titulo, empresa_id`
        );

        if (expiradas.rows.length > 0) {
            const idsExpirados = expiradas.rows.map(v => v.id);

            // Fecha as perguntas vinculadas
            await db.query(
                "UPDATE perguntas SET status = 'encerrada' WHERE votacao_id = ANY($1) AND status != 'encerrada'",
                [idsExpirados]
            );

            // GERA LOG DE ENCERRAMENTO AUTOMÁTICO
            for (const v of expiradas.rows) {
                await registrarLog(
                    req,
                    null,
                    v.empresa_id,
                    'SISTEMA_ENCERRA_VOTACAO',
                    `A votação '${v.titulo}' foi encerrada automaticamente pelo horário programado.`
                );
            }
        }

        // 4. BUSCA DAS VOTAÇÕES (LÓGICA ORIGINAL)
        let query;
        let params = [];

        if (req.user.tipo === 'super_admin') {
            query = `
                SELECT v.*, e.nome as empresa_nome, e.logo_url 
                FROM votacoes v 
                LEFT JOIN empresas e ON v.empresa_id = e.id 
                ORDER BY v.id DESC`;
        } else {
            query = `
                SELECT v.*, e.nome as empresa_nome, e.logo_url 
                FROM votacoes v 
                LEFT JOIN empresas e ON v.empresa_id = e.id 
                WHERE v.empresa_id = $1 
                ORDER BY v.id DESC`;
            params = [req.user.empresa_id];
        }

        const result = await db.query(query, params);
        const votacoesCompletas = await Promise.all(result.rows.map(async (v) => {
            return await buscarVotacaoCompleta(v.id);
        }));

        res.json(votacoesCompletas);
    } catch (e) {
        console.error("Erro ao processar lista de votos:", e);
        res.status(500).json({ error: "Erro ao carregar lista de votações." });
    }
});

// --- ROTA NOVA: BUSCAR LISTA DE USUÁRIOS LOGADOS ---
app.get('/auth/votos/:id/logados', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const vRes = await db.query("SELECT empresa_id FROM votacoes WHERE id = $1", [id]);
        if (vRes.rows.length === 0) return res.status(404).json({ error: "Votação não encontrada" });
        const empresaId = vRes.rows[0].empresa_id;

        const logados = await db.query(
            `SELECT nome, unidade, bloco 
             FROM usuarios 
             WHERE empresa_id = $1 AND tipo = 'votante' AND ultima_atividade > NOW() - INTERVAL '30 seconds' 
             ORDER BY bloco ASC, unidade ASC`,
            [empresaId]
        );
        res.json(logados.rows);
    } catch (e) {
        res.status(500).json({ error: "Erro interno" });
    }
});

// --- GERAR LINK DO GOOGLE MEET (OFICIAL) ---
app.post('/auth/gerar-meet', authenticateToken, async (req, res) => {
    try {
        // 1. Buscar os e-mails de todos os moradores da empresa do administrador logado
        // Assumindo que o seu 'authenticateToken' coloca o empresa_id no req.user
        const empresaId = req.user.empresa_id;

        const moradoresRes = await db.query(
            "SELECT email FROM usuarios WHERE empresa_id = $1 AND email IS NOT NULL",
            [empresaId]
        );

        // Transformar o resultado do banco no formato que o Google exige: [{email: '...'}, {email: '...'}]
        const listaConvidados = moradoresRes.rows.map(m => ({ email: m.email }));

        const event = {
            summary: 'Assembleia Condominial - SpeedVote',
            description: 'Videoconferência gerada automaticamente pelo sistema SpeedVote. Os moradores cadastrados têm entrada direta.',
            start: {
                dateTime: new Date().toISOString(),
                timeZone: 'America/Sao_Paulo',
            },
            end: {
                dateTime: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
                timeZone: 'America/Sao_Paulo',
            },
            // 2. Adicionar a lista de convidados para liberar a entrada sem "pedir"
            attendees: listaConvidados,

            conferenceData: {
                createRequest: {
                    requestId: `speedvote-${Date.now()}`,
                    conferenceSolutionKey: { type: 'hangoutsMeet' }
                }
            },
            // 3. Opcional: Enviar notificações por e-mail (false para não spammar agora, true se quiser que o Google avise eles)
            guestsCanModify: false,
        };

        const response = await calendar.events.insert({
            calendarId: CALENDAR_ID,
            resource: event,
            conferenceDataVersion: 1,
            sendUpdates: 'none', // 'all' se quiser que o Google envie o convite por e-mail automaticamente
        });

        const meetUrl = response.data.hangoutLink;

        if (!meetUrl) {
            throw new Error("O Google não retornou o link do Meet.");
        }

        res.json({ meet_url: meetUrl });
    } catch (e) {
        console.error("Erro na API do Google Calendar:", e.message);
        res.status(500).json({ error: "Erro ao comunicar com o Google para gerar o Meet." });
    }
});
app.post('/auth/voto/criar', authenticateToken, async (req, res) => {
    const {
        titulo,
        descricao,
        perguntas,
        dataInicio,
        dataFim,
        empresaIdAlvo,
        modoCalculo,
        sigilosa,
        casasDecimais,
        meetUrl
    } = req.body;

    let targetEmpresa = req.user.tipo === 'super_admin' ? empresaIdAlvo : req.user.empresa_id;

    const client = await db.connect();
    try {
        await client.query('BEGIN');

        // Define status inicial baseado na data de início
        let statusInicial = 'ativa';
        if (dataInicio && new Date(dataInicio) > new Date()) {
            statusInicial = 'pendente';
        }

        // 1. Insere a Votação (Urna)
        const resVot = await client.query(
            `INSERT INTO votacoes (
                empresa_id, titulo, descricao, data_inicio, data_fim, 
                status, modo_calculo, sigilosa, casas_decimais, meet_url
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
            [
                targetEmpresa,
                titulo,
                descricao,
                dataInicio || null,
                dataFim || null,
                statusInicial,
                modoCalculo || 'unidade',
                sigilosa || false,
                casasDecimais || 4,
                meetUrl || null
            ]
        );

        const votacaoId = resVot.rows[0].id;

        // 2. Loop para inserir as Perguntas (Pautas)
        for (let i = 0; i < perguntas.length; i++) {
            const p = perguntas[i];

            // Suporte para 'texto' ou 'enunciado' vindo do frontend
            const textoFinal = p.texto || p.enunciado;
            const isMultipla = Boolean(p.multipla_escolha);
            const limite = parseInt(p.max_escolhas, 10) || 1;

            const resPerg = await client.query(
                `INSERT INTO perguntas (
                    votacao_id, texto, ordem, status, multipla_escolha, 
                    max_escolhas, voto_direto, tipo_calculo, casas_decimais
                ) VALUES ($1, $2, $3, 'pendente', $4, $5, $6, $7, $8) RETURNING id`,
                [
                    votacaoId,
                    textoFinal,
                    i + 1,
                    isMultipla,
                    limite,
                    Boolean(p.voto_direto),
                    p.tipo_calculo || 'unidade',
                    p.casas_decimais || 4
                ]
            );

            const perguntaId = resPerg.rows[0].id;

            // 3. Loop para inserir as Opções de cada pergunta
            if (p.opcoes && Array.isArray(p.opcoes)) {
                for (let j = 0; j < p.opcoes.length; j++) {
                    const textoOpc = p.opcoes[j].texto;
                    const corOpc = p.opcoes[j].cor || '#3B82F6';

                    if (textoOpc && textoOpc.trim() !== "") {
                        await client.query(
                            "INSERT INTO opcoes (pergunta_id, texto, ordem, cor) VALUES ($1, $2, $3, $4)",
                            [perguntaId, textoOpc, j + 1, corOpc]
                        );
                    }
                }
            }
        }

        // Registra a ação na auditoria
        await registrarLog(req, req.user.id, targetEmpresa, 'CRIAR_VOTACAO', `Criou a nova votação: ${titulo}`);

        await client.query('COMMIT');
        res.json({ message: "Votação criada com sucesso!", id: votacaoId });

    } catch (e) {
        await client.query('ROLLBACK');
        console.error("ERRO AO CRIAR VOTAÇÃO:", e);
        res.status(500).json({ error: "Erro interno ao processar a criação da votação." });
    } finally {
        client.release();
    }
});

app.put('/auth/votos/:id', authenticateToken, async (req, res) => {
    // 🛠️ ALTERAÇÃO: Recebendo casasDecimais do frontend
    const { titulo, descricao, dataInicio, dataFim, perguntas, modoCalculo, sigilosa, casasDecimais, meetUrl } = req.body;
    const votacaoId = req.params.id;
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const atualRes = await client.query("SELECT data_fim, status FROM votacoes WHERE id = $1", [votacaoId]);
        const dataFimAntiga = atualRes.rows[0]?.data_fim;
        const statusAtual = atualRes.rows[0]?.status;

        let novoStatus = statusAtual;
        if (dataInicio && new Date(dataInicio) > new Date()) {
            novoStatus = 'pendente';
        } else if (statusAtual === 'pendente' && (!dataInicio || new Date(dataInicio) <= new Date())) {
            novoStatus = 'ativa';
        } else if (statusAtual === 'encerrada' && dataFim && new Date(dataFim) > new Date()) {
            novoStatus = 'ativa';
        }

        // 🛠️ ALTERAÇÃO: Atualizando a coluna casas_decimais=$8
        await client.query(
            "UPDATE votacoes SET titulo=$1, descricao=$2, data_inicio=$3, data_fim=$4, modo_calculo=$5, status=$6, sigilosa=$7, casas_decimais=$8, meet_url=$9 WHERE id=$10",
            [titulo, descricao, dataInicio || null, dataFim || null, modoCalculo || 'unidade', novoStatus, sigilosa || false, casasDecimais || 4, meetUrl || null, votacaoId]
        );

        if (String(dataFim) !== String(dataFimAntiga)) {
            await registrarLog(req, req.user.id, req.user.empresa_id, 'ALTERAR_DATA_VOTACAO', `Alterou o término da votação '${titulo}'.`);
        } else {
            await registrarLog(req, req.user.id, req.user.empresa_id, 'ALTERAR_VOTACAO', `Alterou dados da votação '${titulo}'.`);
        }

        if (perguntas && Array.isArray(perguntas)) {
            for (let i = 0; i < perguntas.length; i++) {
                const p = perguntas[i];
                let perguntaId = p.id;
                const isMultipla = Boolean(p.multipla_escolha);
                const limite = parseInt(p.max_escolhas, 10) || 1;

                if (!perguntaId || isNaN(perguntaId) || String(perguntaId).startsWith('n-')) {
                    const resP = await client.query(
                        "INSERT INTO perguntas (votacao_id, texto, ordem, status, multipla_escolha, max_escolhas, voto_direto) VALUES ($1, $2, $3, 'pendente', $4, $5, $6) RETURNING id",
                        [votacaoId, p.texto, i + 1, isMultipla, limite, Boolean(p.voto_direto)]
                    );
                    perguntaId = resP.rows[0].id;

                    for (let j = 0; j < p.opcoes.length; j++) {
                        const textoOpc = typeof p.opcoes[j] === 'object' ? p.opcoes[j].texto : p.opcoes[j];
                        const corOpc = typeof p.opcoes[j] === 'object' ? p.opcoes[j].cor : '#3B82F6';
                        if (textoOpc && String(textoOpc).trim() !== "") {
                            await client.query("INSERT INTO opcoes (pergunta_id, texto, ordem, cor) VALUES ($1, $2, $3, $4)", [perguntaId, textoOpc, j + 1, corOpc]);
                        }
                    }
                } else {
                    await client.query(
                        "UPDATE perguntas SET texto=$1, ordem=$2, multipla_escolha=$3, max_escolhas=$4, voto_direto=$5 WHERE id=$6",
                        [p.texto, i + 1, isMultipla, limite, Boolean(p.voto_direto), perguntaId]
                    );
                    const votosCheck = await client.query("SELECT id FROM votos WHERE pergunta_id = $1 LIMIT 1", [perguntaId]);

                    if (votosCheck.rows.length === 0) {
                        await client.query("DELETE FROM opcoes WHERE pergunta_id = $1", [perguntaId]);
                        for (let j = 0; j < p.opcoes.length; j++) {
                            const textoOpc = typeof p.opcoes[j] === 'object' ? p.opcoes[j].texto : p.opcoes[j];
                            const corOpc = typeof p.opcoes[j] === 'object' ? p.opcoes[j].cor : '#3B82F6';
                            if (textoOpc && String(textoOpc).trim() !== "") {
                                await client.query("INSERT INTO opcoes (pergunta_id, texto, ordem, cor) VALUES ($1, $2, $3, $4)", [perguntaId, textoOpc, j + 1, corOpc]);
                            }
                        }
                    }
                }
            }
        }
        await client.query('COMMIT');
        res.json({ message: "Votação atualizada com sucesso!" });
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: "Erro ao atualizar votação." });
    } finally { client.release(); }
});

app.post('/auth/forgot-password', (req, res) => res.json({ message: "Simulação", debug_code: "123456" }));

app.post('/auth/reset-password', (req, res) => res.json({ message: "Senha alterada" }));

app.put('/auth/perguntas/:id/status', authenticateToken, async (req, res) => {
    const { status } = req.body;
    const { id } = req.params;

    try {
        const infoPerg = await db.query("SELECT texto FROM perguntas WHERE id = $1", [id]);
        const textoPergunta = infoPerg.rows[0]?.texto || "Pauta desconhecida";

        const result = await db.query("UPDATE perguntas SET status = $1 WHERE id = $2", [status, id]);
        if (result.rowCount === 0) return res.status(404).json({ error: "Pergunta não encontrada." });

        await registrarLog(
            req,
            req.user.id,
            req.user.empresa_id,
            'ALTERAR_STATUS_PAUTA',
            `Admin alterou a pauta '${textoPergunta}' para: ${status.toUpperCase()}`
        );
        res.json({ message: "Status atualizado!" });
    } catch (e) {
        res.status(500).json({ error: "Erro interno" });
    }
});

app.post('/auth/importar-votantes', authenticateToken, async (req, res) => {
    if (req.user.tipo === 'votante') return res.status(403).json({ error: "Acesso negado." });

    // 🛠️ ALTERAÇÃO: Agora recebemos configEmail também
    const { votantes, configEmail } = req.body;
    if (!votantes || !Array.isArray(votantes)) return res.status(400).json({ error: "Lista inválida." });

    try {
        await db.query('BEGIN');

        // 1. Busca o nome do condomínio para o assunto do e-mail ficar profissional
        const empRes = await db.query("SELECT nome FROM empresas WHERE id = $1", [req.user.empresa_id]);
        const nomeCondominio = empRes.rows[0]?.nome || "nosso sistema";

        // 2. Define a data de disparo com base no que você escolheu na tela
        let dataDisparo = null;
        if (configEmail?.tipo === 'imediato') {
            dataDisparo = new Date(); // Envia agora
        } else if (configEmail?.tipo === 'agendar' && configEmail?.dataAgendada) {
            dataDisparo = new Date(configEmail.dataAgendada); // Envia na data agendada
        }

        for (const v of votantes) {
            // 🛠️ NOVA OPÇÃO: Verifica se a senha veio vazia. Se sim, gera uma automática.
            let senhaPlana = v.senha;
            if (!senhaPlana || String(senhaPlana).trim() === "") {
                // Gera uma senha de 6 caracteres aleatórios (ex: 8F4B2C)
                senhaPlana = crypto.randomBytes(3).toString('hex').toUpperCase();
            }

            // Usa a 'senhaPlana' (digitada na planilha ou gerada agora) para criar o hash no banco
            const senhaCriptografada = await bcrypt.hash(String(senhaPlana), 10);

            // 🛠️ ALTERAÇÃO: Adicionamos a coluna "email" no INSERT e no UPDATE
            await db.query(
                `INSERT INTO usuarios (nome, username, cpf, senha, email, tipo, empresa_id, bloco, unidade, fracao, peso, ultima_atividade) 
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '2000-01-01 00:00:00')
                 ON CONFLICT (empresa_id, bloco, unidade) DO UPDATE SET 
                    nome = EXCLUDED.nome, 
                    username = EXCLUDED.username,
                    senha = EXCLUDED.senha, 
                    email = EXCLUDED.email,
                    peso = EXCLUDED.peso, 
                    cpf = EXCLUDED.cpf,
                    fracao = EXCLUDED.fracao`,
                [v.nome, v.username, v.cpf, senhaCriptografada, v.email || null, 'votante', v.empresa_id, v.bloco, v.unidade, v.fracao, v.peso]
            );

            // 🛠️ ALTERAÇÃO: Se houver ordem de envio E o morador tiver e-mail, vai para a fila!
            if (dataDisparo && v.email && String(v.email).trim() !== "") {
                const assunto = `Credenciais de Acesso - Assembleia ${nomeCondominio}`;

                // Monta o e-mail bem bonito (você pode alterar o link do sistema aqui depois)
                const corpoHtml = `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                        <h2 style="color: #2563eb;">Olá, ${v.nome}</h2>
                        <p>Suas credenciais para acessar a assembleia virtual de <b>${nomeCondominio}</b> foram geradas com sucesso.</p>
                        <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                            <p style="margin: 5px 0;"><b>Seu Login:</b> ${v.username}</p>
                            <p style="margin: 5px 0;"><b>Sua Senha:</b> ${senhaPlana}</p>
                        </div>
                        <p>Guarde esta mensagem com segurança. O link para acessar a votação será disponibilizado pela administração do condomínio.</p>
                        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
                        <p style="font-size: 12px; color: #666;">Mensagem automática. Por favor, não responda este e-mail.</p>
                    </div>
                `;

                // Insere na nossa tabela nova "fila_emails"
                await db.query(
                    `INSERT INTO fila_emails (empresa_id, destinatario_nome, destinatario_email, assunto, corpo_html, data_agendada)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [v.empresa_id, v.nome, v.email, assunto, corpoHtml, dataDisparo]
                );
            }
        }

        await registrarLog(req, req.user.id, req.user.empresa_id, 'IMPORTAR_MORADORES', `Lista de moradores atualizada para a unidade. Total: ${votantes.length} registros.`);
        await db.query('COMMIT');
        res.json({ message: "Importação e atualização concluídas com sucesso!" });
    } catch (e) {
        await db.query('ROLLBACK');
        console.error("ERRO NA IMPORTAÇÃO:", e.message);
        res.status(500).json({ error: "Erro ao processar planilha. Verifique se há nomes de usuários (logins) duplicados na lista." });
    }
});

app.delete('/auth/votos/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        let queryCheck = "SELECT id FROM votacoes WHERE id = $1";
        let paramsCheck = [id];
        if (req.user.tipo !== 'super_admin') {
            queryCheck += " AND empresa_id = $2";
            paramsCheck.push(req.user.empresa_id);
        }
        const check = await client.query(queryCheck, paramsCheck);
        if (check.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: "Votação não encontrada ou sem permissão." });
        }

        await client.query("DELETE FROM historico_votos WHERE votacao_id = $1", [id]);
        await client.query("DELETE FROM votos WHERE votacao_id = $1", [id]);
        await client.query(`DELETE FROM opcoes WHERE pergunta_id IN (SELECT id FROM perguntas WHERE votacao_id = $1)`, [id]);
        await client.query("DELETE FROM perguntas WHERE votacao_id = $1", [id]);
        await client.query("DELETE FROM votacoes WHERE id = $1", [id]);

        await client.query('COMMIT');
        res.json({ message: "Votação e histórico excluídos com sucesso!" });
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Erro ao excluir votação completa:", e);
        res.status(500).json({ error: "Erro interno ao excluir." });
    } finally {
        client.release();
    }
});

app.post('/auth/votar', authenticateToken, async (req, res) => {
    const { votacaoId, perguntaId, opcaoId } = req.body;
    const usuarioId = req.user.id;
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const pCheck = await client.query("SELECT texto, status, multipla_escolha, max_escolhas FROM perguntas WHERE id = $1", [perguntaId]);
        if (pCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: "Pauta não encontrada." });
        }
        const pauta = pCheck.rows[0];

        if (pauta.status !== 'liberada') {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: "Votação fechada." });
        }

        // 🛠️ Buscando configurações e usuário
        const vCheck = await client.query("SELECT modo_calculo, sigilosa, casas_decimais FROM votacoes WHERE id = $1", [votacaoId]);
        const uCheck = await db.query("SELECT peso, fracao, tipo FROM usuarios WHERE id = $1", [usuarioId]);
        const modo = vCheck.rows[0]?.modo_calculo || 'unidade';
        const isSigilosa = vCheck.rows[0]?.sigilosa || false;
        const casas = parseInt(vCheck.rows[0]?.casas_decimais || 4, 10);

        const u = uCheck.rows[0];

        // 👇 TRAVA DE SEGURANÇA
        if (!u) {
            await client.query('ROLLBACK');
            return res.status(401).json({ error: "Sessão inválida ou usuário excluído." });
        }

        let valorVoto = u.tipo === 'votante' ? (modo === 'fracao' ? parseFloat(u.fracao || 0) : parseFloat(u.peso || 1)) : 1.0;

        // 🛠️ LÓGICA DE OPÇÕES (Prepara a lista mesmo que o usuário desmarque tudo)
        let listaOpcoes = [];
        if (opcaoId !== undefined && opcaoId !== null) {
            listaOpcoes = Array.isArray(opcaoId) ? opcaoId : [opcaoId];
        }

        if (pauta.multipla_escolha && listaOpcoes.length > pauta.max_escolhas) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `Limite de ${pauta.max_escolhas} opções excedido.` });
        }

        // 1. VERIFICA SE JÁ TINHA VOTADO ANTES
        const checkVotoAnterior = await client.query("SELECT id FROM votos WHERE usuario_id = $1 AND pergunta_id = $2 LIMIT 1", [usuarioId, perguntaId]);
        const jaVotou = checkVotoAnterior.rows.length > 0;

        // 2. MÁGICA 1: APAGA VOTOS ANTERIORES DAQUELA PAUTA (Permite mudar de voto e desmarcar)
        await client.query("DELETE FROM votos WHERE usuario_id = $1 AND pergunta_id = $2", [usuarioId, perguntaId]);

        // 3. MÁGICA 2: INSERE NOVOS VOTOS COM PROTEÇÃO "DO NOTHING" CONTRA O REACT (Cliques rápidos/duplos)
        for (const idOpc of listaOpcoes) {
            if (idOpc) {
                await client.query(
                    `INSERT INTO votos (votacao_id, pergunta_id, opcao_id, usuario_id, valor_computado) 
                     VALUES ($1, $2, $3, $4, $5) 
                     ON CONFLICT (usuario_id, pergunta_id, opcao_id) DO NOTHING`,
                    [votacaoId, perguntaId, idOpc, usuarioId, valorVoto.toFixed(casas)]
                );
            }
        }

        // 4. REGISTRA NO LOG DE AUDITORIA
        const acaoLog = jaVotou ? 'VOTO_ALTERADO' : 'VOTO_REGISTRADO';
        let detalheLog = "";

        if (isSigilosa) {
            detalheLog = jaVotou
                ? `Alterou o voto na pauta '${pauta.texto}' (Voto Secreto)`
                : `Registrou voto na pauta '${pauta.texto}' (Voto Secreto)`;
        } else {
            if (listaOpcoes.length > 0) {
                const opcoesRes = await client.query("SELECT texto FROM opcoes WHERE id = ANY($1)", [listaOpcoes]);
                const textosEscolhidos = opcoesRes.rows.map(r => r.texto).join(', ');
                detalheLog = jaVotou
                    ? `Alterou o voto na pauta '${pauta.texto}' para: [${textosEscolhidos}]`
                    : `Votou na pauta '${pauta.texto}' na opção: [${textosEscolhidos}]`;
            } else {
                detalheLog = `Removeu o voto na pauta '${pauta.texto}' (Desmarcou a opção)`;
            }
        }

        await registrarLog(req, usuarioId, req.user.empresa_id, acaoLog, detalheLog);

        await client.query('COMMIT');
        const resultFinal = await buscarVotacaoCompleta(votacaoId);
        res.json(resultFinal);

    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Erro interno ao votar:", e);
        res.status(500).json({ error: "Erro interno no banco de dados ao salvar o voto." });
    } finally {
        client.release();
    }
});
app.delete('/auth/perguntas/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const client = await db.connect();

    try {
        await client.query('BEGIN');
        const pauta = await client.query("SELECT texto FROM perguntas WHERE id = $1", [id]);
        await client.query("DELETE FROM votos WHERE pergunta_id = $1", [id]);
        await client.query("DELETE FROM opcoes WHERE pergunta_id = $1", [id]);
        const result = await client.query("DELETE FROM perguntas WHERE id = $1", [id]);

        if (result.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: "Pergunta não encontrada no banco." });
        }

        if (pauta.rows.length > 0) {
            await registrarLog(req, req.user.id, req.user.empresa_id, 'EXCLUIR_PAUTA', `Admin excluiu a pauta: '${pauta.rows[0].texto}'`);
        }

        await client.query('COMMIT');
        res.json({ message: "Pauta excluída com sucesso" });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error("Erro ao excluir pauta:", error);
        res.status(500).json({ error: "Erro interno ao excluir" });
    } finally {
        client.release();
    }
});

app.put('/auth/perguntas/:id/graficos', authenticateToken, async (req, res) => {
    if (req.user.tipo === 'votante') return res.status(403).json({ error: "Acesso negado." });

    const { id } = req.params;
    // 1. Receba o 'liberar_mapa' do corpo da requisição
    const { liberar_pizza, liberar_vertical, liberar_horizontal, liberar_mapa } = req.body;

    try {
        // 2. Atualize a query SQL para incluir a coluna liberar_mapa
        await db.query(
            "UPDATE perguntas SET liberar_pizza = $1, liberar_vertical = $2, liberar_horizontal = $3, liberar_mapa = $4 WHERE id = $5",
            [liberar_pizza, liberar_vertical, liberar_horizontal, liberar_mapa, id]
        );
        res.json({ message: "Permissões de gráficos e mapa atualizadas!" });
    } catch (e) {
        console.error("Erro ao atualizar permissão:", e);
        res.status(500).json({ error: "Erro interno." });
    }
});

app.put('/auth/votos/:id/encerrar', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        // 1. Atualiza o status da votação para encerrada
        await db.query("UPDATE votacoes SET status = 'encerrada', data_fim = NOW() WHERE id = $1", [id]);

        // 2. Atualiza todas as perguntas dessa votação para encerrada
        await db.query("UPDATE perguntas SET status = 'encerrada' WHERE votacao_id = $1", [id]);

        // --- NOVO: GERA OS CÓDIGOS DE AUTENTICIDADE PARA TODOS QUE VOTARAM ---
        await gerarCodigosEncerramento(id);

        // 3. Registra o log de auditoria
        await registrarLog(
            req,
            req.user.id,
            req.user.empresa_id,
            'ENCERRAR_VOTACAO_MANUAL',
            `Votação ID ${id} encerrada manualmente pelo administrador. Códigos de autenticidade gerados.`
        );

        res.json({ message: "Votação encerrada e comprovantes validados com sucesso!" });
    } catch (e) {
        console.error("Erro ao encerrar votação:", e);
        res.status(500).json({ error: "Erro interno ao encerrar votação." });
    }
});

// Rota para salvar a preferência de exibição de quórum no histórico

app.put('/auth/perguntas/:id/config-quorum', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const { exibir_51, exibir_2_3 } = req.body;

    try {
        await db.query(
            // 👇 CORREÇÃO: Nomes exatos das colunas e COALESCE para não apagar o outro sem querer
            "UPDATE perguntas SET exibir_51 = COALESCE($1, exibir_51), exibir_2_3 = COALESCE($2, exibir_2_3) WHERE id = $3",
            [exibir_51, exibir_2_3, id]
        );
        res.json({ message: "Preferência de quórum atualizada!" });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Erro ao salvar preferência." });
    }
});

app.get('/auth/perguntas/:id/mapa-unidades', authenticateToken, async (req, res) => {
    const perguntaId = req.params.id;

    try {
        // 1. Primeiro, descobrimos a qual empresa essa pergunta pertence
        // Isso resolve o problema do Super Admin que tem empresa_id nulo
        const infoPauta = await db.query(
            "SELECT v.empresa_id, v.sigilosa FROM perguntas p JOIN votacoes v ON p.votacao_id = v.id WHERE p.id = $1",
            [perguntaId]
        );

        if (infoPauta.rows.length === 0) {
            return res.status(404).send("Pergunta não encontrada");
        }

        const idDaEmpresaDestaVotacao = infoPauta.rows[0].empresa_id;
        const isSigilosa = infoPauta.rows[0].sigilosa;

        // 2. Busca todos os usuários do tipo 'votante' desta empresa específica
        const unidadesRes = await db.query(
            "SELECT id, unidade, bloco FROM usuarios WHERE empresa_id = $1 AND tipo = 'votante' ORDER BY bloco ASC, unidade ASC",
            [idDaEmpresaDestaVotacao]
        );

        // 3. Busca os votos já realizados para esta pergunta
        const votosRes = await db.query(
            "SELECT v.usuario_id, o.ordem as opcao_idx FROM votos v JOIN opcoes o ON v.opcao_id = o.id WHERE v.pergunta_id = $1",
            [perguntaId]
        );

        const votosMap = {};
        votosRes.rows.forEach(v => votosMap[v.usuario_id] = v.opcao_idx);

        // 4. Monta o Grid
        const grid = unidadesRes.rows.map(u => ({
            unidade: u.unidade,
            bloco: u.bloco,
            votou: !!votosMap[u.id],
            corIndex: isSigilosa ? (votosMap[u.id] ? -1 : null) : (votosMap[u.id] ? votosMap[u.id] - 1 : null)
        }));

        res.json(grid);
    } catch (e) {
        console.error("Erro no mapa:", e);
        res.status(500).send("Erro ao carregar mapa de unidades");
    }
});

app.get('/auth/comprovante/:votacaoId', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;
    const usuarioId = req.user.id;

    try {
        const query = `
            SELECT 
                v.titulo as votacao_titulo, v.data_inicio,
                p.texto as pergunta, o.texto as opcao_escolhida,
                u.nome as usuario_nome, u.unidade, u.bloco,
                e.nome as empresa_nome, e.logo_url as empresa_logo,
                c.codigo_autenticidade -- BUSCA O CÓDIGO SALVO NA TABELA NOVA
            FROM votos vt
            JOIN perguntas p ON vt.pergunta_id = p.id
            JOIN opcoes o ON vt.opcao_id = o.id
            JOIN votacoes v ON vt.votacao_id = v.id
            JOIN usuarios u ON vt.usuario_id = u.id
            JOIN empresas e ON v.empresa_id = e.id
            LEFT JOIN comprovantes c ON c.votacao_id = v.id AND c.usuario_id = u.id
            WHERE vt.votacao_id = $1 AND vt.usuario_id = $2
            ORDER BY p.ordem ASC
        `;
        const result = await db.query(query, [votacaoId, usuarioId]);

        if (result.rows.length === 0) return res.status(404).json({ error: "Sem votos." });

        // Se por algum motivo a votação encerrou e o código não foi gerado, 
        // a gente gera um agora para não deixar o PDF em branco.
        let codigo = result.rows[0].codigo_autenticidade;
        if (!codigo) {
            codigo = crypto.randomBytes(6).toString('hex').toUpperCase();
            await db.query("INSERT INTO comprovantes (votacao_id, usuario_id, codigo_autenticidade) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [votacaoId, usuarioId, codigo]);
        }

        const dadosCompletos = result.rows.map(row => ({
            ...row,
            codigo_autenticidade: codigo
        }));

        res.json(dadosCompletos);
    } catch (e) {
        res.status(500).json({ error: "Erro interno" });
    }
});

// --- ROTA DE PRESENÇA CORRIGIDA (Substitua a sua da linha 582 pela esta) ---
app.get('/auth/relatorios/:votacaoId/presenca', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;

    try {
        // 1. Busca os dados gerais da votação
        const votRes = await db.query(`
            SELECT v.titulo, v.data_inicio, v.data_fim, e.id as empresa_id, e.nome as empresa_nome, e.cnpj as empresa_cnpj, e.logo_url 
            FROM votacoes v
            LEFT JOIN empresas e ON v.empresa_id = e.id
            WHERE v.id = $1
        `, [votacaoId]);

        if (votRes.rows.length === 0) return res.status(404).json({ error: "Votação não encontrada." });

        const votacao = votRes.rows[0];

        // 2. Query corrigida: Variáveis $1 e $2 alinhadas perfeitamente
        const presencaRes = await db.query(`
            SELECT 
                u.nome, 
                u.username as login, 
                u.bloco, 
                u.unidade,
                
                (SELECT MIN(created_at) FROM audit_logs WHERE usuario_id = u.id AND acao = 'LOGIN' AND created_at::date = $1::date) as data_hora_entrada,
                
                (SELECT ip_address FROM audit_logs WHERE usuario_id = u.id AND acao = 'LOGIN' AND created_at::date = $1::date ORDER BY created_at ASC LIMIT 1) as ip,
                
                (SELECT MAX(created_at) FROM audit_logs WHERE usuario_id = u.id AND acao = 'LOGOUT' AND created_at::date = $1::date) as data_logout
                
            FROM usuarios u
            WHERE u.id IN (
                SELECT usuario_id FROM votos WHERE votacao_id = $2
                UNION
                SELECT usuario_id FROM historico_votos WHERE votacao_id = $2
            )
            ORDER BY u.nome ASC
        `, [votacao.data_inicio, votacaoId]); // ✅ CORREÇÃO AQUI: Mandando apenas as 2 variáveis usadas

        res.json({
            info: votacao,
            presencas: presencaRes.rows
        });
    } catch (e) {
        console.error("Erro ao gerar relatório de presença:", e);
        res.status(500).json({ error: "Erro interno no backend." });
    }
});

app.get('/auth/relatorios/:votacaoId/acessos', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;

    try {
        const votRes = await db.query(`
            SELECT v.titulo, v.data_inicio, v.data_fim, e.nome as empresa_nome, e.logo_url 
            FROM votacoes v
            LEFT JOIN empresas e ON v.empresa_id = e.id
            WHERE v.id = $1
        `, [votacaoId]);

        if (votRes.rows.length === 0) return res.status(404).json({ error: "Votação não encontrada" });
        const votacao = votRes.rows[0];

        // --- CORREÇÃO: Olhando 24 horas para trás (tempo de vida do Token) ---
        // --- BUSCA DE ACESSOS: APENAS DO DIA EXATO DA ASSEMBLEIA ---
        const acessosRes = await db.query(`
            SELECT 
                al.created_at, al.acao, al.ip_address, al.user_agent,
                u.nome, u.bloco, u.unidade, u.fracao
            FROM audit_logs al
            JOIN usuarios u ON al.usuario_id = u.id
            WHERE u.empresa_id = $1 
              AND u.tipo = 'votante'
              AND al.created_at::date = $2::date
              AND al.acao IN ('LOGIN', 'LOGOUT')
            ORDER BY al.created_at ASC
        `, [votacao.empresa_id, votacao.data_inicio]); // ✅ Limpo e direto no dia

        res.json({
            info: votacao,
            acessos: acessosRes.rows
        });
    } catch (e) {
        console.error("Erro ao gerar extrato de acessos:", e);
        res.status(500).json({ error: "Erro interno ao buscar dados." });
    }
});

app.get('/auth/relatorios/:votacaoId/matriz', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;

    try {
        // 1. Busca info da votação
        const votRes = await db.query(`
            SELECT v.*, e.nome as empresa_nome, e.cnpj as empresa_cnpj, e.logo_url 
            FROM votacoes v
            LEFT JOIN empresas e ON v.empresa_id = e.id
            WHERE v.id = $1
        `, [votacaoId]);

        if (votRes.rows.length === 0) return res.status(404).json({ error: "Votação não encontrada" });
        const votacao = votRes.rows[0];

        // 2. Busca TODOS os votantes da empresa
        const usuariosRes = await db.query(`
            SELECT id, nome, bloco, unidade, peso, fracao 
            FROM usuarios 
            WHERE empresa_id = $1 AND tipo = 'votante'
            ORDER BY bloco ASC, unidade ASC, nome ASC
        `, [votacao.empresa_id]);

        // 3. Busca quem esteve online EXATAMENTE NO DIA da assembleia (para marcar Presença)
        const presencaRes = await db.query(`
            SELECT usuario_id FROM votos WHERE votacao_id = $1
            UNION
            SELECT usuario_id FROM historico_votos WHERE votacao_id = $1
        `, [votacaoId]);

        const usuariosPresentes = presencaRes.rows.map(r => r.usuario_id);

        // 4. Busca as perguntas
        const perguntasRes = await db.query(`SELECT id, texto FROM perguntas WHERE votacao_id = $1 ORDER BY ordem ASC`, [votacaoId]);

        // 5. Busca os VOTOS (Procura tanto na tabela de votos ativa quanto no histórico)
        const votosRes = await db.query(`
            SELECT v.usuario_id, v.pergunta_id, o.texto as texto_opcao, v.valor_computado as peso_voto
            FROM votos v JOIN opcoes o ON v.opcao_id = o.id WHERE v.votacao_id = $1
            UNION ALL
            SELECT usuario_id, pergunta_id, texto_opcao, peso_voto as valor_computado
            FROM historico_votos WHERE votacao_id = $1
        `, [votacaoId]);

        res.json({
            info: votacao,
            usuarios: usuariosRes.rows,
            presentes: usuariosPresentes,
            perguntas: perguntasRes.rows,
            votos: votosRes.rows
        });
    } catch (e) {
        console.error("Erro na matriz:", e);
        res.status(500).json({ error: "Erro interno" });
    }
});

// =======================================================================
// ROTA NOVA: RELATÓRIO DE QUÓRUM LEGAL (2/3 E 51%)
// =======================================================================
app.get('/auth/relatorios/:votacaoId/quorum', authenticateToken, async (req, res) => {
    const { votacaoId } = req.params;

    try {
        // 1. Pega os dados gerais da votação e da empresa
        const votRes = await db.query(`
            SELECT v.titulo, v.data_inicio, v.data_fim, e.id as empresa_id, e.nome as empresa_nome, e.cnpj as empresa_cnpj, e.logo_url 
            FROM votacoes v
            LEFT JOIN empresas e ON v.empresa_id = e.id
            WHERE v.id = $1
        `, [votacaoId]);

        if (votRes.rows.length === 0) return res.status(404).json({ error: "Votação não encontrada." });
        const votacao = votRes.rows[0];

        // 2. Calcula a BASE LEGAL DO CONDOMÍNIO (O Total Absoluto)
        // Soma as frações e os pesos (unidades) de TODOS os moradores ativos daquele condomínio
        const totalRes = await db.query(`
            SELECT 
                COALESCE(SUM(peso), 0) as total_unidades,
                COALESCE(SUM(fracao), 0) as total_fracoes
            FROM usuarios 
            WHERE empresa_id = $1 AND tipo = 'votante'
        `, [votacao.empresa_id]);

        const baseCondominio = totalRes.rows[0];

        // 3. Busca os VOTOS APROVADOS de cada pauta ("Sim" ou "Aprov...")
        const pautasRes = await db.query(`
            SELECT 
                p.id as pergunta_id,
                p.texto as pauta_texto,
                COALESCE(SUM(u.peso), 0) as aprovacao_unidades,
                COALESCE(SUM(u.fracao), 0) as aprovacao_fracoes
            FROM perguntas p
            LEFT JOIN opcoes o ON o.pergunta_id = p.id AND (o.texto ILIKE '%sim%' OR o.texto ILIKE '%aprov%')
            LEFT JOIN votos v ON v.opcao_id = o.id
            LEFT JOIN usuarios u ON v.usuario_id = u.id
            WHERE p.votacao_id = $1
            GROUP BY p.id, p.texto, p.ordem
            ORDER BY p.ordem ASC
        `, [votacaoId]);

        // 4. Devolve tudo mastigado para o Frontend montar o PDF
        res.json({
            info: votacao,
            base_legal: {
                total_unidades: Number(baseCondominio.total_unidades),
                total_fracoes: Number(baseCondominio.total_fracoes)
            },
            pautas: pautasRes.rows.map(p => ({
                ...p,
                aprovacao_unidades: Number(p.aprovacao_unidades),
                aprovacao_fracoes: Number(p.aprovacao_fracoes)
            }))
        });

    } catch (e) {
        console.error("Erro ao gerar relatório de quórum:", e);
        res.status(500).json({ error: "Erro interno no backend ao calcular quórum legal." });
    }
});

app.listen(3000, () => console.log("🚀 Servidor Multi-Tenant Rodando!"));