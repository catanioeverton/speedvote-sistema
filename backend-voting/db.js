import pkg from 'pg';
const { Pool } = pkg;

// Configuração da conexão
const pool = new Pool({
    user: 'postgres',     // Ou 'admin', conforme funcionou no seu teste
    host: 'localhost',
    database: 'voto_online_db',
    password: 'admin123', // Sua senha
    port: 5432,
});

// Apenas avisa que conectou, mas NÃO fecha o programa
pool.on('connect', () => {
    console.log('✅ Base de Dados conectada!');
});

pool.on('error', (err) => {
    console.error('❌ Erro inesperado no banco:', err);
    process.exit(-1);
});

export default pool;