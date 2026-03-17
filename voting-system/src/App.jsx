import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, Link, useLocation, useParams } from 'react-router-dom';
import ImportadorMoradores from './ImportadorMoradores';
import { jsPDF } from "jspdf";
import autoTable from 'jspdf-autotable';
import {
    Vote, LayoutGrid, LogOut, ArrowRight, PlusSquare, ChevronRight, Trash2,
    CheckCircle, User, Users, UserPlus, X, Lock, KeyRound, Eye, EyeOff,
    Building, Pencil, FilterX, StopCircle, PlayCircle, Settings,
    BarChart3, Radio, Smartphone, MousePointer2, Mail, FileText,
    AlertTriangle, Search, Check, AlertCircle, Paperclip, MessageSquare, Download, Video
} from 'lucide-react';
// --- COMPONENTE INLINE DE VOTAÇÃO ---
const PautaVotacaoInline = ({ pergunta, votacaoId, carregarDados, token, selecoesGlobais, setSelecoesGlobais }) => {

    // Pega as seleções específicas DESSA pergunta (se existirem), ou começa vazio
    const selecoes = selecoesGlobais[pergunta.id] || [];

    const isMultipla = Boolean(pergunta.multipla_escolha === true || String(pergunta.multipla_escolha) === 'true');

    // 🛠️ DETECTA SE O MODO VOTO DIRETO ESTÁ ATIVO
    const isVotoDireto = Boolean(pergunta.voto_direto === true || String(pergunta.voto_direto) === 'true');

    const limite = isMultipla ? (parseInt(pergunta.max_escolhas, 10) || 1) : 1;

    const [toast, setToast] = useState({ visivel: false, mensagem: '', tipo: 'sucesso' });

    const mostrarToast = (mensagem, tipo = 'sucesso') => {
        setToast({ visivel: true, mensagem, tipo });
        setTimeout(() => {
            setToast(prev => ({ ...prev, visivel: false }));
        }, 3000);
    };

    // 🛠️ NOVA FUNÇÃO: Gerar link do Google Meet (COLOCADA NO LUGAR CERTO)
    const gerarLinkMeet = async () => {
        mostrarToast('Conectando aos servidores do Google...', 'sucesso');
        try {
            const res = await fetch('http://localhost:3000/auth/gerar-meet', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setFormData(prev => ({ ...prev, meetUrl: data.meet_url }));
                mostrarToast("Sala do Google Meet criada com sucesso!", "sucesso");
            } else {
                mostrarToast("Erro ao gerar link no Google.", "erro");
            }
        } catch (e) {
            mostrarToast("Erro de conexão.", "erro");
        }
    };

    // 🛠️ FUNÇÃO DE REGISTRO IMEDIATO (USADA NO MODO DIRETO)
    const dispararVotoImediato = async (novasSelecoes) => {
        try {
            const res = await fetch('http://localhost:3000/auth/votar', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    votacaoId: votacaoId,
                    perguntaId: pergunta.id,
                    // Se for múltipla, envia o array. Se for única, envia o primeiro item do array.
                    opcaoId: isMultipla ? novasSelecoes : novasSelecoes[0]
                })
            });

            if (res.ok) {
                carregarDados(); // Atualiza os gráficos do Admin em tempo real
            }
        } catch (error) {
            console.error("Erro no registro automático:", error);
        }
    };

    const toggleSelecao = (opcaoId) => {
        setSelecoesGlobais(prevGlobais => {
            const escolhasAtuais = prevGlobais[pergunta.id] || [];
            let novasEscolhas;

            // 1. Calcula quais seriam as novas escolhas baseadas no clique
            if (escolhasAtuais.includes(opcaoId)) {
                novasEscolhas = escolhasAtuais.filter(item => item !== opcaoId);
            } else if (!isMultipla) {
                novasEscolhas = [opcaoId];
            } else if (escolhasAtuais.length < limite) {
                novasEscolhas = [...escolhasAtuais, opcaoId];
            } else {
                mostrarToast(`O limite máximo é de ${limite} opções.`, 'erro');
                return prevGlobais;
            }

            // 🛠️ 2. SE O MODO DIRETO ESTIVER ATIVO, ENVIA PARA O BANCO NA HORA
            if (isVotoDireto) {
                dispararVotoImediato(novasEscolhas);
            }

            return {
                ...prevGlobais,
                [pergunta.id]: novasEscolhas
            };
        });
    };

    const confirmarVoto = async () => {
        if (selecoes.length === 0) return mostrarToast("Escolha ao menos uma opção antes de confirmar.", 'erro');
        try {
            const res = await fetch('http://localhost:3000/auth/votar', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    votacaoId: votacaoId,
                    perguntaId: pergunta.id,
                    opcaoId: isMultipla ? selecoes : selecoes[0]
                })
            });

            if (res.ok) {
                mostrarToast("Voto registrado com sucesso!", 'sucesso');
                setSelecoesGlobais(prev => ({ ...prev, [pergunta.id]: [] }));
                carregarDados();
            } else {
                const erro = await res.json();
                mostrarToast(erro.error || "Erro ao registrar o voto.", 'erro');
            }
        } catch (error) {
            mostrarToast("Erro de conexão com o servidor.", 'erro');
        }
    };

    return (
        <div className="bg-blue-600/10 border border-blue-500/30 p-5 md:p-8 rounded-2xl md:rounded-[2rem] mb-10 animate-in fade-in zoom-in duration-500 text-left w-full overflow-hidden">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-blue-400 text-[11px] font-black uppercase tracking-[0.2em]">
                    {isVotoDireto ? 'Votação Instantânea' : 'Pauta em Votação'}
                </h2>
                {isMultipla && (
                    <span className="bg-blue-500/20 text-blue-300 px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest">
                        Escolha até {limite}
                    </span>
                )}
            </div>

            <p className="text-white text-xl md:text-2xl font-black mb-6 md:mb-8 leading-tight tracking-tighter break-words">{pergunta.texto}</p>

            <div className="space-y-4 mb-2 relative z-10">
                {pergunta.opcoes.map((op) => {
                    const isSelected = selecoes.includes(op.id);
                    return (
                        <button
                            key={op.id}
                            onClick={() => toggleSelecao(op.id)}
                            className={`w-full flex items-center justify-between p-5 md:p-6 rounded-2xl border cursor-pointer transition-all duration-300 group ${isSelected
                                ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.2)] scale-[1.02]'
                                : 'bg-white/5 border-white/5 hover:border-white/20 hover:bg-white/10'
                                }`}
                        >
                            <span className={`text-left text-base md:text-lg font-bold transition-colors ${isSelected ? 'text-cyan-50' : 'text-gray-400 group-hover:text-gray-200'}`}>
                                {op.texto}
                            </span>

                            <div className={`w-6 h-6 rounded-full flex items-center justify-center border transition-all duration-300 shrink-0 ${isSelected
                                ? 'bg-cyan-400 border-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.5)]'
                                : 'border-gray-500 group-hover:border-gray-400'
                                }`}>
                                {isSelected && <Check size={14} className="text-[#050A18] stroke-[4px]" />}
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* 🛠️ LÓGICA DE EXIBIÇÃO DO BOTÃO OU AVISO */}
            {!isVotoDireto && (
                <button
                    onClick={confirmarVoto}
                    disabled={selecoes.length === 0}
                    className={`w-full py-4 rounded-2xl mt-8 uppercase font-black tracking-widest transition-all shadow-xl ${selecoes.length > 0
                        ? 'bg-blue-600 hover:bg-blue-500 text-white hover:scale-[1.02]'
                        : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-white/5'
                        }`}
                >
                    {selecoes.length > 1 ? `Confirmar ${selecoes.length} Votos` : 'Confirmar Voto'}
                </button>
            )}

            {/* Se for Voto Direto, nada será renderizado aqui embaixo */}

            {toast.visivel && (
                <div className="fixed top-10 left-1/2 -translate-x-1/2 z-[9999] animate-fade-in animate-slide-up">
                    <div className={`glass-premium flex items-center gap-3 px-6 py-4 rounded-full border shadow-2xl ${toast.tipo === 'sucesso'
                        ? 'border-green-500/30 bg-green-500/10 shadow-[0_10px_40px_rgba(34,197,94,0.2)]'
                        : 'border-red-500/30 bg-red-500/10 shadow-[0_10px_40px_rgba(239,68,68,0.2)]'
                        }`}>
                        {toast.tipo === 'sucesso' ? <CheckCircle size={20} className="text-green-400" /> : <AlertCircle size={20} className="text-red-400" />}
                        <span className={`text-sm font-bold tracking-wide ${toast.tipo === 'sucesso' ? 'text-green-50' : 'text-red-50'}`}>
                            {toast.mensagem}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- LANDING PAGE PREMIUM ---
const LandingPage = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-[#020617] text-white font-sans scroll-smooth overflow-hidden selection:bg-cyan-500/30 relative">

            {/* EFEITO DE MALHA/GRID AO FUNDO (Substitui imagem complexa) */}
            <div className="fixed inset-0 pointer-events-none opacity-[0.03] z-0"
                style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)', backgroundSize: '50px 50px' }}>
            </div>

            {/* HEADER FLUTUANTE (Glassmorphism) */}
            <header className="fixed top-0 left-0 w-full z-50 glass-premium border-b-0 border-white/5">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between relative z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.3)]">
                            <Vote size={22} className="text-white" />
                        </div>
                        <span className="text-xl font-bold tracking-tighter text-white">SPEED<span className="text-cyan-400">VOTE</span></span>
                    </div>

                    <nav className="hidden md:flex items-center gap-8 text-xs font-bold uppercase tracking-widest text-gray-400">
                        <a href="#solucoes" className="hover:text-cyan-400 transition-colors">Soluções</a>
                        <a href="#como-funciona" className="hover:text-cyan-400 transition-colors">Processo</a>
                        <a href="#orcamento" className="hover:text-cyan-400 transition-colors text-cyan-400">Contato</a>
                    </nav>

                    <button
                        onClick={() => navigate('/login')}
                        className="relative group px-6 py-2.5 rounded-full text-xs font-bold uppercase transition-all flex items-center gap-2 overflow-hidden border border-cyan-500/30 hover:border-cyan-400 bg-cyan-950/20"
                    >
                        <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-cyan-500/20 to-blue-600/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                        <User size={16} className="text-cyan-400 group-hover:text-white transition-colors" />
                        <span className="text-cyan-400 group-hover:text-white transition-colors relative z-10">Portal do Cliente</span>
                    </button>
                </div>
            </header>

            {/* 1. HERO SECTION (A Nova Era) */}
            <section className="relative pt-40 pb-32 px-6 max-w-7xl mx-auto flex flex-col items-center justify-center min-h-[90vh] text-center z-10">
                <div className="glow-bg top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] opacity-50"></div>

                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/10 glass-premium mb-8 animate-fade-up">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                    <span className="text-gray-300 text-[10px] font-black uppercase tracking-[0.2em]">Sistema Operacional Online</span>
                </div>

                <h1 className="text-5xl md:text-7xl lg:text-8xl font-black leading-[1.1] tracking-tighter mb-6 animate-fade-up delay-100">
                    A Nova Era da <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-500 to-purple-500">
                        Votação Digital
                    </span>
                </h1>

                <p className="text-gray-400 text-lg md:text-xl max-w-2xl font-medium mb-12 animate-fade-up delay-200">
                    Segura, Rápida e Transparente. Plataforma de alta performance para assembleias, convenções e ambientes corporativos.
                </p>

                <div className="flex flex-col sm:flex-row gap-6 animate-fade-up delay-300">
                    <button onClick={() => navigate('/login')} className="px-10 py-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-[#020617] font-black uppercase tracking-widest text-sm transition-all shadow-[0_0_30px_rgba(34,211,238,0.4)] hover:shadow-[0_0_50px_rgba(34,211,238,0.6)] hover:-translate-y-1">
                        Começar Agora
                    </button>
                    <a href="#como-funciona" className="px-10 py-4 rounded-2xl glass-premium text-white font-bold uppercase tracking-widest text-sm transition-all hover:bg-white/5 border border-white/10 hover:border-white/30 flex items-center justify-center gap-2">
                        Ver Processo <ArrowRight size={16} />
                    </a>
                </div>
            </section>

            {/* 2. CARDS DE FEATURES (Glass + Glow) */}
            <section id="solucoes" className="py-24 relative z-10">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="grid md:grid-cols-3 gap-6">
                        {[
                            { icon: <Lock size={32} />, title: "Segurança Absoluta", desc: "Criptografia de ponta a ponta e registros imutáveis no banco de dados." },
                            { icon: <BarChart3 size={32} />, title: "Quórum em Tempo Real", desc: "Acompanhe frações, pesos e aprovações no exato milissegundo do voto." },
                            { icon: <CheckCircle size={32} />, title: "Validação Jurídica", desc: "Comprovantes com Hash de Autenticidade para respaldo legal imediato." }
                        ].map((feature, i) => (
                            <div key={i} className={`glass-premium p-10 rounded-[2rem] group hover:border-cyan-500/50 transition-all duration-500 hover:-translate-y-2 relative overflow-hidden animate-fade-up delay-${(i + 1) * 100}`}>
                                <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/10 rounded-full blur-2xl -mr-10 -mt-10 group-hover:bg-cyan-500/20 transition-all"></div>
                                <div className="text-cyan-400 mb-6 group-hover:scale-110 transition-transform origin-left">{feature.icon}</div>
                                <h3 className="text-xl font-bold mb-3">{feature.title}</h3>
                                <p className="text-gray-400 text-sm leading-relaxed">{feature.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* 3. PROCESSO VERTICAL (Pulsing Circles) */}
            <section id="como-funciona" className="py-32 relative z-10 bg-gradient-to-b from-transparent via-[#050f2e] to-transparent">
                <div className="max-w-4xl mx-auto px-6 text-center mb-20">
                    <h2 className="text-cyan-400 font-black uppercase tracking-[0.4em] text-xs mb-4">Metodologia</h2>
                    <h3 className="text-4xl md:text-5xl font-black tracking-tighter">O Fluxo da Decisão.</h3>
                </div>

                <div className="max-w-3xl mx-auto px-6 relative">
                    {/* Linha Central Brilhante */}
                    <div className="absolute left-[39px] md:left-1/2 top-0 bottom-0 w-[2px] bg-gradient-to-b from-transparent via-cyan-500/50 to-transparent md:-translate-x-1/2"></div>

                    {[
                        { icon: <Settings />, title: "1. Formulação", desc: "Criação ágil de pautas no painel do administrador." },
                        { icon: <Smartphone />, title: "2. Votação", desc: "Moradores acessam via smartphone com interface otimizada." },
                        { icon: <LayoutGrid />, title: "3. Interpretação", desc: "Algoritmos calculam pesos e frações ideais instantaneamente." },
                        { icon: <FileText />, title: "4. Relatórios", desc: "Matriz de auditoria e lista de presença geradas em PDF 1-click." }
                    ].map((step, i) => (
                        <div key={i} className={`relative flex flex-col md:flex-row items-start md:items-center gap-8 mb-16 ${i % 2 === 0 ? 'md:flex-row-reverse text-left md:text-right' : 'text-left'}`}>

                            {/* Círculo Central Pulsante */}
                            <div className="absolute left-0 md:left-1/2 md:-translate-x-1/2 w-20 h-20 flex items-center justify-center">
                                <div className="absolute inset-0 bg-cyan-500/20 rounded-full animate-ping opacity-75 duration-1000"></div>
                                <div className="w-12 h-12 glass-premium rounded-full flex items-center justify-center text-cyan-400 border border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.5)] z-10">
                                    {step.icon}
                                </div>
                            </div>

                            {/* Conteúdo */}
                            <div className="ml-24 md:ml-0 md:w-1/2 md:px-12 pt-2 md:pt-0">
                                <h4 className="text-2xl font-bold mb-2">{step.title}</h4>
                                <p className="text-gray-400">{step.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* 4. DADOS (Métricas Gigantes) */}
            <section className="py-24 border-y border-white/5 bg-white/[0.01] relative z-10">
                <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-10 text-center">
                    {[
                        { label: "Uptime", value: "99.9%" },
                        { label: "Experiência", value: "+25 Anos" },
                        { label: "Votos Auditados", value: "100%" },
                        { label: "Dispositivo", value: "Mobile" }
                    ].map((stat, i) => (
                        <div key={i}>
                            <span className="block text-4xl md:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-500 mb-2 tracking-tighter">
                                {stat.value}
                            </span>
                            <span className="text-[10px] uppercase tracking-[0.2em] text-cyan-500 font-bold">{stat.label}</span>
                        </div>
                    ))}
                </div>
            </section>

            {/* 5. FORMULÁRIO DE CONTATO (Minimalista) */}
            <section id="orcamento" className="py-32 relative z-10">
                <div className="max-w-2xl mx-auto px-6 text-center">
                    <h2 className="text-3xl md:text-5xl font-black mb-4">Pronto para evoluir?</h2>
                    <p className="text-gray-400 mb-12">Solicite um orçamento e leve nossa tecnologia para o seu próximo evento.</p>

                    <form className="flex flex-col gap-8 text-left">
                        <div className="relative group">
                            <input type="text" placeholder=" " required className="w-full bg-transparent border-b border-white/20 py-4 text-white focus:outline-none focus:border-cyan-400 transition-colors peer placeholder-transparent" />
                            <label className="absolute left-0 top-4 text-gray-500 text-sm peer-focus:-top-3 peer-focus:text-[10px] peer-focus:text-cyan-400 peer-valid:-top-3 peer-valid:text-[10px] peer-valid:text-gray-400 transition-all uppercase tracking-widest font-bold pointer-events-none">Seu Nome / Empresa</label>
                        </div>

                        <div className="relative group">
                            <input type="email" placeholder=" " required className="w-full bg-transparent border-b border-white/20 py-4 text-white focus:outline-none focus:border-cyan-400 transition-colors peer placeholder-transparent" />
                            <label className="absolute left-0 top-4 text-gray-500 text-sm peer-focus:-top-3 peer-focus:text-[10px] peer-focus:text-cyan-400 peer-valid:-top-3 peer-valid:text-[10px] peer-valid:text-gray-400 transition-all uppercase tracking-widest font-bold pointer-events-none">E-mail de Contato</label>
                        </div>

                        <button type="button" className="mt-8 px-8 py-5 rounded-2xl glass-premium text-cyan-400 font-black uppercase tracking-[0.2em] text-xs hover:bg-cyan-500/10 hover:border-cyan-400 hover:shadow-[0_0_30px_rgba(34,211,238,0.2)] transition-all">
                            Solicitar Contato Especializado
                        </button>
                    </form>
                </div>
            </section>

            {/* FOOTER */}
            <footer className="py-8 text-center text-[10px] font-black uppercase tracking-[0.5em] text-gray-600 border-t border-white/5 relative z-10 bg-[#020617]">
                © {new Date().getFullYear()} SPEEDVOTE - SISTEMAS DE VOTAÇÃO.
            </footer>
        </div>
    );
};

// --- TELA DE LOGIN ---
const AuthScreen = ({ onLoginSuccess }) => {
    const [identificador, setIdentificador] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();

    // 🛠️ ADICIONE ESTE BLOCO AQUI (O que estava faltando):
    const [toast, setToast] = useState({ visivel: false, mensagem: '', tipo: 'sucesso' });
    const mostrarToast = (mensagem, tipo = 'sucesso') => {
        setToast({ visivel: true, mensagem, tipo });
        setTimeout(() => setToast(prev => ({ ...prev, visivel: false })), 3000);
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            const res = await fetch('http://localhost:3000/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identificador, password })
            });
            if (res.ok) {
                const data = await res.json();
                localStorage.setItem('user', JSON.stringify(data.user));
                localStorage.setItem('token', data.token);
                onLoginSuccess();
                navigate('/dashboard');
            } else {
                // Agora o mostrarToast vai funcionar aqui!
                mostrarToast("Credenciais incorretas. Tente novamente.", 'erro');
            }
        } catch (error) {
            mostrarToast("Erro de conexão! O servidor está offline?", 'erro');
        }
    };

    return (
        <div className="min-h-screen bg-[#050A18] flex items-center justify-center p-6 text-white text-center font-sans font-bold">
            <div className="w-full max-w-md bg-white/5 backdrop-blur-3xl border border-white/10 p-10 rounded-[2.5rem] shadow-2xl relative">
                <h2 className="text-2xl font-bold uppercase mb-10 tracking-tight">Login</h2>
                <form onSubmit={handleLogin} className="space-y-4 text-left">
                    <input type="text" value={identificador} onChange={(e) => setIdentificador(e.target.value)} placeholder="E-mail ou Usuário" className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 outline-none focus:border-blue-500 font-bold" />
                    <div className="relative">
                        <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha" className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 pr-12 outline-none focus:border-blue-500 font-bold" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors">
                            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                    </div>
                    <button type="submit" className="w-full bg-blue-600 py-4 rounded-2xl font-bold uppercase shadow-xl hover:scale-105 transition-all mt-4">Entrar</button>
                </form>
            </div>

            {/* 🛠️ ADICIONE O HTML DO TOAST AQUI NO FINAL DO RETURN: */}
            {toast.visivel && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[9999] animate-fade-in animate-slide-up">
                    <div className={`glass-premium flex items-center gap-3 px-8 py-4 rounded-2xl border shadow-2xl ${toast.tipo === 'sucesso' ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                        {toast.tipo === 'sucesso' ? <CheckCircle size={20} className="text-green-400" /> : <AlertCircle size={20} className="text-red-400" />}
                        <span className={`text-sm font-black uppercase tracking-widest ${toast.tipo === 'sucesso' ? 'text-green-50' : 'text-red-50'}`}>{toast.mensagem}</span>
                    </div>
                </div>
            )}
        </div>
    );
};
// --- GESTÃO DE EMPRESAS ---

const TelaEmpresas = () => {

    const [modalEmpresa, setModalEmpresa] = useState({ aberto: false, idEmpresa: null });
    const [empresas, setEmpresas] = useState([]);
    const [novaEmpresa, setNovaEmpresa] = useState({ nome: '', cnpj: '' });
    const [empresaParaImportar, setEmpresaParaImportar] = useState(null);

    const token = localStorage.getItem('token');
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const [modalLimpar, setModalLimpar] = useState({ aberto: false, idEmpresa: null });
    const [toast, setToast] = useState({ visivel: false, mensagem: '', tipo: 'sucesso' });

    const mostrarToast = (mensagem, tipo = 'sucesso') => {
        setToast({ visivel: true, mensagem, tipo });
        setTimeout(() => setToast(prev => ({ ...prev, visivel: false })), 3000);
    };

    const carregar = async () => {
        try {
            const res = await fetch('http://localhost:3000/auth/empresas', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) setEmpresas(await res.json());
        } catch (e) { console.error("Erro ao carregar empresas"); }
    };

    // --- NOVA FUNÇÃO DE UPLOAD DE LOGO ---
    const fazerUploadLogo = async (event, empresaId) => {
        const file = event.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('logo', file);

        try {
            const res = await fetch(`http://localhost:3000/auth/empresas/${empresaId}/logo`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }, // Não coloque 'Content-Type' aqui, o fetch resolve isso com o FormData
                body: formData
            });

            if (res.ok) {
                mostrarToast("Logo atualizada com sucesso!", 'sucesso'); //
                carregar();
            } else {
                const erro = await res.json();
                alert(erro.error || "Erro no upload");
            }
        } catch (err) {
            alert("Erro de conexão ao subir imagem.");
        }
    };
    // -------------------------------------

    useEffect(() => {
        carregar();
        if (user.tipo !== 'super_admin' && user.empresa_id) {
            setEmpresaParaImportar(user.empresa_id);
        }
    }, []);

    const criar = async () => {
        if (!novaEmpresa.nome || !novaEmpresa.cnpj) return mostrarToast("Preencha todos os campos da empresa.", 'erro');
        try {
            const res = await fetch('http://localhost:3000/auth/empresas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(novaEmpresa)
            });
            if (res.ok) {
                mostrarToast("Empresa cadastrada com sucesso!", 'sucesso');
                carregar();
            }
        } catch (e) { alert("Erro ao criar empresa."); }
    };

    const excluir = async (id) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/empresas/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setEmpresas(prev => prev.filter(e => e.id !== id));
                setModalEmpresa({ aberto: false, idEmpresa: null }); // Fecha o modal após excluir
            }
        } catch (e) { alert("Erro de conexão."); }
    };
    const excluirTodosMoradores = async (id) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/empresas/${id}/limpar-moradores`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                mostrarToast("Lista de moradores removida com sucesso!", 'sucesso'); //
            } else {
                const erro = await res.json();
                mostrarToast(erro.error || "Erro ao remover moradores.", 'erro');
            }
        } catch (e) { mostrarToast("Erro de conexão.", 'erro'); }
    };
    return (
        <div className="animate-fade-in flex flex-col items-center font-sans font-bold relative text-white">
            <div className="w-full max-w-4xl">
                <h2 className="text-4xl font-bold text-white mb-8 text-left tracking-tighter">Empresas</h2>

                {user.tipo !== 'votante' && (
                    <>


                        {/* 🛠️ ALTERAÇÃO: Trocamos o '?' por '&&' e removemos toda a parte após o ':' */}
                        {empresaParaImportar && (
                            <div className="mb-10 animate-fade-in bg-white/5 p-8 rounded-[2.5rem] border border-white/10 shadow-2xl">
                                <div className="flex justify-between items-start mb-6 text-left">
                                    <div>
                                        <h3 className="text-xl font-bold text-white uppercase tracking-tighter">Gestão de Moradores</h3>
                                        <p className="text-blue-400 text-[10px] uppercase tracking-widest mt-1 font-black">
                                            Condomínio: {empresas.find(e => String(e.id) === String(empresaParaImportar))?.nome || 'Carregando...'}
                                        </p>
                                    </div>
                                    <div className="flex gap-3">
                                        <button
                                            onClick={() => setModalLimpar({ aberto: true, idEmpresa: empresaParaImportar })}
                                            className="bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[9px] font-black uppercase px-4 py-2 rounded-xl border border-red-500/20 transition-all shadow-lg"
                                        >
                                            Limpar Moradores
                                        </button>
                                        {user.tipo === 'super_admin' && (
                                            <button
                                                onClick={() => setEmpresaParaImportar(null)}
                                                className="text-gray-500 hover:text-white uppercase text-[10px] font-bold transition-colors"
                                            >
                                                Fechar
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <ImportadorMoradores
                                    empresaId={empresaParaImportar}
                                    onImportSuccess={(qtd) => mostrarToast(`${qtd} moradores importados com sucesso!`, 'sucesso')}
                                />
                            </div>
                        )}
                    </>
                )}

                {user.tipo === 'super_admin' && !empresaParaImportar && (
                    <div className="bg-white/5 border border-white/10 rounded-[2.5rem] p-8 mb-8 shadow-xl">
                        <h3 className="text-white font-bold mb-4 uppercase text-xs tracking-widest">Cadastrar Empresa</h3>
                        <div className="flex flex-col md:flex-row gap-4">
                            <input
                                value={novaEmpresa.nome}
                                onChange={e => setNovaEmpresa({ ...novaEmpresa, nome: e.target.value })}
                                placeholder="Nome da empresa"
                                className="w-full md:flex-1 bg-[#111936]/50 border border-white/10 rounded-xl p-4 text-white outline-none focus:border-blue-500/50 transition-all"
                            />
                            <input
                                value={novaEmpresa.cnpj}
                                onChange={e => setNovaEmpresa({ ...novaEmpresa, cnpj: e.target.value })}
                                placeholder="CNPJ"
                                className="w-full md:flex-1 bg-[#111936]/50 border border-white/10 rounded-xl p-4 text-white outline-none focus:border-blue-500/50 transition-all"
                            />
                            <button
                                onClick={criar}
                                className="w-full md:w-auto bg-blue-600 py-4 md:py-0 px-8 rounded-xl font-black text-white text-xs uppercase hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/20"
                            >
                                Adicionar
                            </button>
                        </div>
                    </div>
                )}

                {!empresaParaImportar && (
                    <div className="space-y-4">
                        {empresas.map(e => (
                            <div key={e.id} className="bg-white/5 p-4 md:p-6 rounded-2xl border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center text-white group hover:border-blue-500/40 hover:bg-white/[0.07] transition-all shadow-lg gap-4 md:gap-0">

                                <div className="flex items-center gap-4 text-left w-full md:w-auto overflow-hidden">
                                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#111936] border border-white/10 flex items-center justify-center shrink-0">
                                        {e.logo_url ? (
                                            <img src={e.logo_url} alt="Logo" className="w-full h-full object-contain" />
                                        ) : (
                                            <Building size={24} className="text-gray-600" />
                                        )}
                                    </div>
                                    <div className="truncate">
                                        <p className="font-black text-base md:text-lg tracking-tighter truncate">{e.nome}</p>
                                        <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold truncate">{e.cnpj}</p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto pt-3 border-t border-white/10 md:border-none md:pt-0">
                                    {user.tipo === 'super_admin' && (
                                        <>
                                            <label className="cursor-pointer text-[10px] font-black uppercase bg-white/5 hover:bg-white/10 text-gray-400 border border-white/10 px-3 md:px-4 py-2 rounded-lg transition-all flex-1 md:flex-none text-center">
                                                Logo
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    accept="image/*"
                                                    onChange={(evt) => fazerUploadLogo(evt, e.id)}
                                                />
                                            </label>

                                            <button
                                                onClick={() => setEmpresaParaImportar(e.id)}
                                                className="text-[10px] font-black uppercase bg-blue-500/10 hover:bg-blue-500/30 text-blue-400 border border-blue-500/20 px-3 md:px-4 py-2 rounded-lg transition-all flex-1 md:flex-none text-center"
                                            >
                                                Planilha
                                            </button>
                                        </>
                                    )}
                                    <button
                                        onClick={() => navigate('/dashboard', { state: { filtroEmpresa: e.id, filtroStatus: 'encerrada', nomeEmpresa: e.nome } })}
                                        className="text-[10px] font-black uppercase bg-white/5 hover:bg-white/10 text-gray-400 border border-white/10 px-3 md:px-4 py-2 rounded-lg transition-all flex-1 md:flex-none text-center"
                                    >
                                        Histórico
                                    </button>
                                    <button
                                        onClick={() => navigate('/dashboard', { state: { filtroEmpresa: e.id, filtroStatus: 'ativa', nomeEmpresa: e.nome } })}
                                        className="text-[10px] font-black uppercase bg-green-500/10 hover:bg-green-500/30 text-green-400 border border-green-500/20 px-3 md:px-4 py-2 rounded-lg transition-all flex-1 md:flex-none text-center"
                                    >
                                        Ver Ativas
                                    </button>
                                    {user.tipo === 'super_admin' && (
                                        <button
                                            onClick={() => setModalEmpresa({ aberto: true, idEmpresa: e.id })}
                                            className="bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white border border-red-500/20 transition-colors px-3 py-2 rounded-lg ml-auto md:ml-0 shrink-0"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {modalLimpar.aberto && (
                    <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[250] flex items-center justify-center p-4 animate-fade-in">
                        <div className="glass-premium p-10 rounded-[2.5rem] max-w-md w-full text-center border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.15)] relative overflow-hidden">

                            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>

                            <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 relative z-10">
                                <FilterX size={32} className="text-red-500" />
                            </div>

                            <h3 className="text-2xl font-black text-white mb-3 tracking-tighter relative z-10 uppercase">Limpar Moradores?</h3>
                            <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">
                                Isso excluirá <strong>TODOS</strong> os moradores deste condomínio. <br />
                                <span className="text-red-400 italic">Administradores não serão afetados.</span>
                            </p>

                            <div className="flex gap-4 relative z-10">
                                <button
                                    onClick={() => setModalLimpar({ aberto: false, idEmpresa: null })}
                                    className="flex-1 py-4 rounded-xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 border border-white/10 transition-all"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={async () => {
                                        await excluirTodosMoradores(modalLimpar.idEmpresa);
                                        setModalLimpar({ aberto: false, idEmpresa: null });
                                    }}
                                    className="flex-1 py-4 rounded-xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-lg transition-all"
                                >
                                    Confirmar Limpeza
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            {/* --- MODAL DE CONFIRMAÇÃO CRÍTICA --- */}
            {modalEmpresa.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/95 backdrop-blur-xl z-[250] flex items-center justify-center p-4 animate-fade-in">
                    <div className="glass-premium p-8 md:p-12 rounded-[3rem] max-w-lg w-full text-center border border-red-500/50 shadow-[0_0_80px_rgba(239,68,68,0.2)] relative overflow-hidden">

                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-red-600/20 rounded-full blur-[100px] animate-pulse pointer-events-none"></div>

                        <div className="w-20 h-20 bg-red-500/20 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-red-500/40 relative z-10">
                            <AlertTriangle size={40} className="text-red-500 animate-bounce" />
                        </div>

                        <h3 className="text-3xl font-black text-white mb-4 tracking-tighter relative z-10 uppercase">Atenção Crítica</h3>
                        <p className="text-gray-300 text-base mb-10 leading-relaxed relative z-10 font-medium">
                            Você está prestes a apagar <strong>permanentemente</strong> este condomínio. <br />
                            <span className="text-red-400 font-bold italic">Todas as votações e usuários vinculados serão deletados agora.</span>
                        </p>

                        <div className="flex flex-col sm:flex-row gap-4 relative z-10 font-bold">
                            <button
                                onClick={() => setModalEmpresa({ aberto: false, idEmpresa: null })}
                                className="flex-1 py-5 rounded-2xl font-bold uppercase text-[10px] tracking-[0.2em] text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={() => excluir(modalEmpresa.idEmpresa)}
                                className="flex-1 py-5 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] text-white bg-red-600 hover:bg-red-500 shadow-[0_10px_30px_rgba(239,68,68,0.4)] hover:-translate-y-1 transition-all"
                            >
                                Confirmar Exclusão
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* --- MODAL DE CONFIRMAÇÃO: LIMPAR MORADORES --- */}
            {modalLimpar.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[250] flex items-center justify-center p-4 animate-fade-in">
                    <div className="glass-premium p-10 rounded-[2.5rem] max-w-md w-full text-center border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.15)] relative overflow-hidden">
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>
                        <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 relative z-10">
                            <FilterX size={32} className="text-red-500" />
                        </div>
                        <h3 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter relative z-10">Limpar Moradores?</h3>
                        <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">
                            Isso excluirá <strong>TODOS</strong> os moradores deste condomínio. <br />
                            <span className="text-red-400 italic">Administradores não serão afetados.</span>
                        </p>
                        <div className="flex gap-4 relative z-10">
                            <button onClick={() => setModalLimpar({ aberto: false, idEmpresa: null })} className="flex-1 py-4 rounded-xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 border border-white/10 transition-all">Cancelar</button>
                            <button onClick={() => { excluirTodosMoradores(modalLimpar.idEmpresa); setModalLimpar({ aberto: false, idEmpresa: null }); }} className="flex-1 py-4 rounded-xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-lg transition-all">Confirmar Limpeza</button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- TOAST DE SUCESSO/ERRO --- */}
            {toast.visivel && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[300] animate-fade-in animate-slide-up">
                    <div className={`glass-premium flex items-center gap-3 px-8 py-4 rounded-2xl border shadow-2xl ${toast.tipo === 'sucesso' ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                        {toast.tipo === 'sucesso' ? <CheckCircle size={20} className="text-green-400" /> : <AlertCircle size={20} className="text-red-400" />}
                        <span className={`text-sm font-black uppercase tracking-widest ${toast.tipo === 'sucesso' ? 'text-green-50' : 'text-red-50'}`}>{toast.mensagem}</span>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- GESTÃO DE USUÁRIOS ---
const TelaUsuarios = () => {
    const [listaUsuarios, setListaUsuarios] = useState([]);
    const [empresas, setEmpresas] = useState([]);
    const [empresaAtiva, setEmpresaAtiva] = useState('Administradores');
    const [showModal, setShowModal] = useState(false);
    const [msg, setMsg] = useState({ type: '', text: '' });
    const [editId, setEditId] = useState(null);
    const [modalUsuario, setModalUsuario] = useState({ aberto: false, idUsuario: null });
    const [showToast, setShowToast] = useState(false);

    const [nome, setNome] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [empresaId, setEmpresaId] = useState('');
    const [tipoConta, setTipoConta] = useState('votante');
    const [peso, setPeso] = useState('1');
    const [fracao, setFracao] = useState('0,0000');

    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    // Procure a função handleExcluirUsuario no topo do componente:
    const handleExcluirUsuario = async (id) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/usuarios/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (res.ok) {
                // ✅ CORREÇÃO: Chamando a função correta desta tela
                carregarUsuarios();
                setModalUsuario({ aberto: false, idUsuario: null });

                setShowToast(true);
                setTimeout(() => setShowToast(false), 3000);
            } else {
                alert("Erro ao excluir usuário.");
            }
        } catch (error) {
            console.error("Erro de conexão:", error);
        }
    };

    // E no final do componente, o botão dentro do Modal deve ser exatamente este:
    <button
        onClick={() => handleExcluirUsuario(modalUsuario.idUsuario)}
        className="flex-1 py-4 rounded-xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-lg transition-all"
    >
        Sim, Excluir
    </button>
    const carregarUsuarios = async () => {
        try {
            const res = await fetch('http://localhost:3000/auth/usuarios/lista', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) setListaUsuarios(await res.json());
        } catch (e) { console.error("Erro ao carregar lista"); }
    };

    useEffect(() => {
        carregarUsuarios();
        if (user.tipo === 'super_admin') {
            fetch('http://localhost:3000/auth/empresas', { headers: { 'Authorization': `Bearer ${token}` } })
                .then(r => r.json()).then(setEmpresas);
        }
    }, []);

    const empresasDasAbas = [
        'Administradores', // ✅ Adicionamos a aba manualmente aqui
        ...new Set(listaUsuarios
            .filter(u => u.tipo !== 'super_admin') // Mantemos o filtro aqui para as abas seguintes serem apenas empresas
            .map(u => u.empresa_nome || 'Sem Empresa')
        )
    ];

    const usuariosFiltrados = empresaAtiva === 'Administradores'
        ? listaUsuarios.filter(u => u.tipo === 'super_admin')
        : listaUsuarios.filter(u => (u.empresa_nome || 'Sem Empresa') === empresaAtiva && u.tipo !== 'super_admin');

    const abrirModalCriar = () => {
        setEditId(null);
        setNome(''); setUsername(''); setEmail(''); setPassword(''); setConfirmPassword(''); setEmpresaId(''); setTipoConta('votante');
        setPeso('1'); setFracao('0,0000');
        setMsg({ type: '', text: '' });
        setShowModal(true);
    };

    const abrirModalEditar = (u) => {
        setEditId(u.id);
        setNome(u.nome || '');
        setUsername(u.username || '');
        setEmail(u.email || '');
        setTipoConta(u.tipo || 'admin');
        setPeso(u.peso || '1');

        // 🛠️ LOGICA INTELIGENTE: Detecta a precisão original do banco
        if (u.fracao !== undefined && u.fracao !== null) {
            const valorString = String(u.fracao);
            const partes = valorString.split('.');

            // Se tiver casas decimais, conta quantas são. Se não, usa 4 como padrão.
            const precisao = partes[1] ? partes[1].length : 4;

            // Garante que mostre no mínimo 2 e no máximo 6 para não quebrar o layout
            const precisaoFinal = Math.min(Math.max(precisao, 2), 6);

            setFracao(Number(u.fracao).toFixed(precisaoFinal).replace('.', ','));
        } else {
            setFracao('0,0000');
        }

        setEmpresaId(u.empresa_id || '');
        setMsg({ type: '', text: '' });
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMsg({ type: '', text: '' });
        if (!editId && password !== confirmPassword) { setMsg({ type: 'error', text: 'As senhas não coincidem!' }); return; }

        try {
            const body = {
                nome, username, email, password,
                tipo: tipoConta,
                peso: tipoConta === 'super_admin' ? 0 : (parseInt(peso) || 1),
                fracao: tipoConta === 'super_admin'
                    ? '0.0000'
                    : (fracao ? String(fracao).replace(',', '.') : '0.0000'),
                empresaId: tipoConta === 'super_admin' ? null : (user.tipo === 'super_admin' ? empresaId : user.empresa_id)
            };

            let url = editId ? `http://localhost:3000/auth/usuarios/${editId}` : 'http://localhost:3000/auth/signup';
            let method = editId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(body)
            });

            if (res.ok) {
                setMsg({ type: 'success', text: 'Sucesso!' });
                carregarUsuarios();
                setTimeout(() => setShowModal(false), 1000);
            } else {
                const errData = await res.json();
                setMsg({ type: 'error', text: errData.error || 'Erro na operação' });
            }
        } catch (e) { setMsg({ type: 'error', text: 'Erro de conexão' }); }
    };

    return (
        <div className="animate-fade-in flex flex-col items-center font-sans font-bold relative text-white">
            <div className="w-full flex justify-between items-end mb-8 text-left">
                <div>
                    <h2 className="text-4xl font-bold tracking-tighter">Gestão de Usuários</h2>
                    <p className="text-gray-400 text-[10px] uppercase tracking-[0.3em] font-black mt-1">Configuração de Coeficientes e Acessos</p>
                </div>
                {user.tipo !== 'votante' && (
                    <button onClick={abrirModalCriar} className="bg-blue-600 px-6 py-3 rounded-xl flex items-center gap-2 hover:bg-blue-500 transition-all shadow-lg text-xs uppercase font-black tracking-widest">
                        <UserPlus size={18} /> Novo Usuário
                    </button>
                )}
            </div>

            <div className="w-full flex gap-2 mb-8 overflow-x-auto pb-4 no-scrollbar border-b border-white/5">
                {empresasDasAbas.map(emp => (
                    <button
                        key={emp}
                        onClick={() => setEmpresaAtiva(emp)}
                        className={`px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border ${empresaAtiva === emp
                            ? emp === 'Administradores'
                                ? 'bg-blue-600 border-blue-400 text-white' // Cor especial para a aba de Admins
                                : 'bg-blue-600 border-blue-400 text-white shadow-lg'
                            : 'bg-white/5 border-white/10 text-gray-500 hover:text-white'
                            }`}
                    >
                        {emp}
                    </button>
                ))}
            </div>

            <div className="w-full max-w-5xl bg-white/5 border border-white/10 rounded-[2.5rem] p-8 shadow-2xl text-left">
                <h3 className="text-xl font-bold mb-6 uppercase tracking-widest text-blue-400 border-b border-white/5 pb-4">
                    {empresaAtiva} <span className="text-gray-500 ml-2 font-medium">({usuariosFiltrados.length})</span>
                </h3>

                <div className="grid grid-cols-1 gap-3">
                    {usuariosFiltrados.map(u => {
                        const ehVotante = u.tipo === 'votante' || u.tipo === 'morador';

                        return (
                            <div key={u.id} className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0 bg-[#111936]/50 p-4 md:p-5 rounded-2xl border border-white/5 hover:border-blue-500/30 transition-all group shadow-inner">
                                <div className="flex items-center gap-4 md:gap-6 w-full md:w-auto overflow-hidden">
                                    <div className="p-3 bg-blue-600/10 rounded-xl text-blue-400 border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white transition-all">
                                        <User size={20} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-3 mb-1">
                                            <p className="text-lg font-black tracking-tight">{u.nome}</p>
                                            <span className="text-[9px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20 font-black">@{u.username}</span>
                                            {u.tipo === 'super_admin' && <span className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-black uppercase">Global</span>}
                                        </div>

                                        <div className="flex gap-4 items-center">
                                            {/* 🛠️ ALTERAÇÃO: Agora mostra o e-mail para QUALQUER usuário que possua um cadastrado */}
                                            {u.email && (
                                                <p className="text-[11px] text-gray-500 font-bold lowercase flex items-center gap-1">
                                                    <Mail size={12} className="text-blue-500/50" /> {u.email}
                                                </p>
                                            )}

                                            {u.tipo !== 'super_admin' && (
                                                <>
                                                    {/* Adiciona a barrinha separadora apenas se houver e-mail para não ficar colado */}
                                                    {u.email && <div className="h-3 w-px bg-white/10" />}

                                                    <div className="flex gap-4">
                                                        <span className="text-[11px] font-black uppercase text-blue-400 tracking-widest">
                                                            Peso: <span className="text-white ml-1">{u.peso || 1}</span>
                                                        </span>
                                                        <span className="text-[11px] font-black uppercase text-green-400 tracking-widest">
                                                            Fração: <span className="text-white ml-1">
                                                                {u.fracao !== undefined && u.fracao !== null ? (() => {
                                                                    const s = String(u.fracao);
                                                                    const p = s.split('.')[1] ? s.split('.')[1].length : 4;
                                                                    return Number(u.fracao).toFixed(Math.min(Math.max(p, 2), 6)).replace('.', ',');
                                                                })() : '0,0000'}
                                                            </span>
                                                        </span>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    {user.tipo !== 'votante' && (
                                        <>
                                            {/* 🛡️ TRAVA VISUAL: Se for o ID 1, não mostra botões de Editar ou Excluir */}
                                            {u.username !== 'admin' ? (
                                                <>
                                                    <button onClick={() => abrirModalEditar(u)} className="p-3 bg-blue-600/10 text-blue-400 rounded-xl hover:bg-blue-600 hover:text-white transition-all border border-blue-500/10">
                                                        <Pencil size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => setModalUsuario({ aberto: true, idUsuario: u.id })}
                                                        className="p-3 bg-red-600/10 text-red-500 rounded-xl hover:bg-red-600 hover:text-white transition-all border border-red-500/10"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </>
                                            ) : (
                                                /* Opcional: Mostra um ícone de cadeado para indicar que é protegido */
                                                <div className="p-3 text-gray-600 opacity-40" title="Administrador Mestre Protegido">
                                                    <Lock size={18} />
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* --- MODAL DE EDIÇÃO --- */}
            {showModal && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[100] flex items-center justify-center p-4">
                    <div className="bg-[#111936] w-full max-w-xl p-10 rounded-[3rem] border border-white/10 shadow-3xl relative animate-in fade-in zoom-in duration-300">
                        <button onClick={() => setShowModal(false)} className="absolute top-8 right-8 text-gray-500 hover:text-white transition-colors"><X size={24} /></button>

                        <h2 className="text-2xl font-black text-white mb-8 text-center uppercase tracking-tighter">
                            {editId ? 'Editar Registro' : 'Novo Acesso'}
                        </h2>

                        {msg.text && <div className={`mb-4 p-3 rounded-xl text-center text-xs font-bold uppercase tracking-widest ${msg.type === 'error' ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>{msg.text}</div>}

                        <form onSubmit={handleSubmit} className="space-y-4">
                            {tipoConta === 'super_admin' && (
                                <div className="p-6 bg-blue-500/10 border border-purple-500/20 rounded-2xl text-center animate-in fade-in slide-in-from-top-4 duration-500">
                                    <Lock size={24} className="text-purple-400 mx-auto mb-2" />
                                    <p className="text-[10px] text-purple-300 font-black uppercase tracking-widest leading-relaxed">
                                        Acesso Global: Este perfil não possui Coeficientes <br /> ou vínculo com empresas específicas.
                                    </p>
                                </div>
                            )}

                            {user.tipo === 'super_admin' && (
                                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 mb-2">
                                    <label className="text-[10px] text-gray-500 uppercase font-black ml-2 mb-2 block tracking-widest">Selecione o tipo de usuário</label>
                                    <select
                                        value={tipoConta}
                                        onChange={e => setTipoConta(e.target.value)}
                                        // ALTERAÇÃO AQUI: Trocamos focus:border-purple-500/50 por focus:border-cyan-500/50 (ou blue-500/50)
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-white font-bold outline-none focus:border-cyan-500/50 transition-all"
                                    >
                                        <option value="votante" className="bg-[#111936] text-white">Morador (Votante)</option>
                                        <option value="admin" className="bg-[#111936] text-white">Administrador de Empresa</option>
                                        <option value="super_admin" className="bg-[#111936] text-white">Super Admin (Global)</option>
                                    </select>
                                </div>
                            )}

                            {/* Substitua os campos de Nome/Login e o antigo campo de E-mail por este bloco: */}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-blue-400 uppercase font-black ml-2 mb-1 block tracking-widest">Nome Completo</label>
                                    <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: João Silva" className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white outline-none focus:border-blue-500 transition-all font-bold" required />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-blue-400 uppercase font-black ml-2 mb-1 block tracking-widest">Usuário (Login)</label>
                                    <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Ex: joao.silva" className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white outline-none focus:border-blue-500 transition-all font-bold" required />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] text-blue-400 uppercase font-black ml-2 mb-1 block tracking-widest">E-mail (Para envio de senhas)</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="morador@exemplo.com"
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white outline-none focus:border-blue-500 transition-all font-bold"
                                />
                            </div>

                            {tipoConta !== 'super_admin' && (
                                <>
                                    <div className="grid grid-cols-2 gap-4 p-4 bg-blue-500/5 rounded-2xl border border-blue-500/10 shadow-inner">
                                        <div>
                                            <label className="text-[10px] text-blue-400 uppercase font-black ml-2 mb-2 block tracking-widest">Peso</label>
                                            <input type="number" value={peso} onChange={(e) => setPeso(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-white outline-none focus:border-blue-500 transition-all font-black text-center" />
                                        </div>
                                        <div>
                                            <label className="text-[10px] text-green-400 uppercase font-black ml-2 mb-2 block tracking-widest">
                                                Fração (Coeficiente)
                                            </label>
                                            <input
                                                type="text"
                                                value={fracao}
                                                onChange={(e) => {
                                                    const val = e.target.value.replace(/[^0-9.,]/g, '');
                                                    setFracao(val);
                                                }}
                                                className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-white outline-none focus:border-blue-500 transition-all font-black text-center"
                                            />
                                        </div>
                                    </div>

                                    {user.tipo === 'super_admin' && (
                                        <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                                            <label className="text-[10px] text-gray-500 uppercase font-black ml-2 mb-2 block tracking-widest">Empresa / Condomínio</label>
                                            <select
                                                value={empresaId}
                                                onChange={e => setEmpresaId(e.target.value)}
                                                className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-white font-bold outline-none"
                                                required={tipoConta !== 'super_admin'}
                                            >
                                                <option value="" className="bg-[#111936]">Selecione...</option>
                                                {empresas.map(emp => <option key={emp.id} value={emp.id} className="bg-[#111936]">{emp.nome}</option>)}
                                            </select>
                                        </div>
                                    )}


                                    {/* --- MODAL DE CONFIRMAÇÃO: EXCLUIR USUÁRIO --- */}
                                    {modalUsuario.aberto && (
                                        <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[250] flex items-center justify-center p-4 animate-fade-in">
                                            <div className="glass-premium p-10 rounded-[2.5rem] max-w-md w-full text-center border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.15)] relative overflow-hidden">
                                                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>
                                                <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 relative z-10">
                                                    <Trash2 size={32} className="text-red-500" />
                                                </div>
                                                <h3 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter relative z-10">Excluir Usuário?</h3>
                                                <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">Esta ação removerá o acesso desta pessoa permanentemente. Deseja continuar?</p>
                                                <div className="flex gap-4 relative z-10">
                                                    <button onClick={() => setModalUsuario({ aberto: false, idUsuario: null })} className="flex-1 py-4 rounded-xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 border border-white/10 transition-all">Cancelar</button>

                                                    <button
                                                        onClick={() => handleExcluirUsuario(modalUsuario.idUsuario)}
                                                        className="flex-1 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:-translate-y-1 transition-all"
                                                    >
                                                        Sim, Excluir
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* --- TOAST DE SUCESSO --- */}
                                    {showToast && (
                                        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[300] animate-fade-in animate-slide-up">
                                            <div className="glass-premium flex items-center gap-3 px-8 py-4 rounded-2xl border border-green-500/30 bg-green-500/10 shadow-[0_10px_40px_rgba(34,197,94,0.2)]">
                                                <CheckCircle size={20} className="text-green-400" />
                                                <span className="text-sm font-black uppercase tracking-widest text-green-50">Usuário excluído com sucesso!</span>
                                            </div>
                                        </div>
                                    )}


                                </>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={editId ? "Senha (vazio mantém)" : "Senha"} className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white outline-none focus:border-blue-500 transition-all font-bold" required={!editId} />
                                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirmar" className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white outline-none focus:border-blue-500 transition-all font-bold" required={!editId || password.length > 0} />
                            </div>

                            <button type="submit" className="w-full bg-blue-600 py-4 rounded-2xl font-black uppercase shadow-xl hover:bg-blue-500 hover:scale-[1.02] transition-all mt-4 tracking-widest text-sm">
                                {editId ? 'Salvar Alterações' : 'Criar Novo Acesso'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL DE CONFIRMAÇÃO: EXCLUIR USUÁRIO --- */}
            {modalUsuario.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[200] flex items-center justify-center p-4 animate-fade-in">
                    <div className="glass-premium p-8 md:p-10 rounded-[2.5rem] max-w-md w-full text-center border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.15)] relative overflow-hidden">

                        {/* Brilho Vermelho no fundo */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>

                        <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 relative z-10">
                            <Trash2 size={32} className="text-red-500" />
                        </div>

                        <h3 className="text-2xl font-black text-white mb-3 tracking-tighter relative z-10">Excluir Usuário?</h3>
                        <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">
                            Esta ação removerá o acesso desta pessoa permanentemente. Deseja continuar?
                        </p>

                        <div className="flex gap-4 relative z-10">
                            <button
                                onClick={() => setModalUsuario({ aberto: false, idUsuario: null })}
                                className="flex-1 py-4 rounded-2xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={() => handleExcluirUsuario(modalUsuario.idUsuario)}
                                className="flex-1 py-4 rounded-xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-lg transition-all"
                            >
                                Sim, Excluir
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- TELA DE CRIAÇÃO ---
const TelaCriar = ({ carregarDados }) => {
    const sequenciaCores = ["#22C55E", "#3B82F6", "#F59E0B", "#EF4444", "#06B6D4", "#3d3d3d", "#ffffff", "#27352e", "#3c1971", "#000000"];
    const [toast, setToast] = useState({ visivel: false, mensagem: '', tipo: 'sucesso' });
    const [arquivoEdital, setArquivoEdital] = useState(null);

    const fazerUploadEdital = async (votacaoId) => {
        if (!arquivoEdital) return;
        const uploadData = new FormData();
        uploadData.append('edital', arquivoEdital);
        try {
            await fetch(`http://localhost:3000/auth/votos/${votacaoId}/edital`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: uploadData
            });
        } catch (error) {
            console.error("Erro ao subir edital:", error);
        }
    };
    // Adicione logo após a linha do state 'toast'
    const mostrarToast = (mensagem, tipo = 'sucesso') => {
        setToast({ visivel: true, mensagem, tipo });
        setTimeout(() => {
            setToast(prev => ({ ...prev, visivel: false }));
        }, 3000);
    };
    const location = useLocation();
    const navigate = useNavigate();
    const [step, setStep] = useState(1);

    const [formData, setFormData] = useState({
        titulo: '',
        descricao: '',
        meetUrl: '',
        modoCalculo: 'unidade',
        casasDecimais: 4,
        sigilosa: false,
        dataInicio: '',
        dataFim: '',
        perguntas: [{
            // ✅ MUDOU AQUI
            id: 'n-' + Date.now(),
            texto: '',
            voto_direto: false,
            opcoes: [
                { texto: '', cor: '#22C55E' }, // Cor 0
                { texto: '', cor: '#3B82F6' }  // Cor 1
            ],
            multipla_escolha: false,
            max_escolhas: 1
        }]
    });

    const [empresas, setEmpresas] = useState([]);
    const [empresaAlvo, setEmpresaAlvo] = useState('');
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    const gerarLinkMeet = async () => {
        mostrarToast('Conectando aos servidores do Google...', 'sucesso');
        try {
            const res = await fetch('http://localhost:3000/auth/gerar-meet', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setFormData(prev => ({ ...prev, meetUrl: data.meet_url }));
                mostrarToast("Sala do Google Meet criada com sucesso!", "sucesso");
            } else {
                mostrarToast("Erro ao gerar link no Google.", "erro");
            }
        } catch (e) {
            mostrarToast("Erro de conexão.", "erro");
        }
    };

    useEffect(() => {
        if (user.tipo === 'super_admin') {
            fetch('http://localhost:3000/auth/empresas', {
                headers: { 'Authorization': `Bearer ${token}` }
            })
                .then(r => r.json())
                .then(dados => setEmpresas(dados))
                .catch(err => console.error("Erro ao carregar empresas:", err));
        }
    }, []);

    useEffect(() => {
        const editData = location.state?.editData;
        if (editData) {
            const formatarDataLocal = (dataBanco) => {
                if (!dataBanco) return '';
                const data = new Date(dataBanco);
                const dLocal = new Date(data.getTime() - (data.getTimezoneOffset() * 60000));
                return dLocal.toISOString().slice(0, 16);
            };

            setFormData({
                id: editData.id,
                titulo: editData.titulo || '',
                descricao: editData.descricao || '',
                meetUrl: editData.meet_url || '',
                modoCalculo: editData.modo_calculo || 'unidade',
                casasDecimais: editData.casas_decimais || 4,
                sigilosa: editData.sigilosa || false,
                dataInicio: formatarDataLocal(editData.data_inicio),
                dataFim: formatarDataLocal(editData.data_fim),
                // Quase no final do bloco setFormData dentro do useEffect
                perguntas: editData.perguntas ? editData.perguntas.map(p => ({
                    id: p.id,
                    texto: p.texto,
                    voto_direto: p.voto_direto || false,
                    multipla_escolha: p.multipla_escolha || false,
                    max_escolhas: p.max_escolhas || 1,
                    opcoes: p.opcoes.map(op => ({
                        texto: typeof op === 'object' ? op.texto : op,
                        cor: typeof op === 'object' ? op.cor : '#3B82F6'
                    }))
                    // ✅ MUDOU AQUI NA LINHA DE BAIXO (O FALLBACK)
                })) : [{
                    id: 'n-' + Date.now(), texto: '', opcoes: [
                        { texto: '', cor: '#22C55E' },
                        { texto: '', cor: '#3B82F6' }
                    ], multipla_escolha: false, max_escolhas: 1
                }]
            });
            setEmpresaAlvo(editData.empresa_id || '');
        }
    }, [location.state]);

    // ✅ CORREÇÃO: Agora adiciona um OBJETO com cor, não uma string vazia
    const handleAddOpcao = (id) => setFormData({
        ...formData,
        perguntas: formData.perguntas.map(p => {
            if (p.id === id) {
                const totalAtual = p.opcoes.length;
                let novaCor;

                // Se já temos 10 opções (índices 0 a 9), a próxima (11ª) será fixa
                if (totalAtual >= 10) {
                    novaCor = "#1a64db";
                } else {
                    // Segue sua sequência original até a 10ª
                    novaCor = sequenciaCores[totalAtual % sequenciaCores.length];
                }

                return {
                    ...p,
                    opcoes: [...p.opcoes, { texto: '', cor: novaCor }]
                };
            }
            return p;
        })
    });
    // Ajuste também o handleAddPergunta para as novas perguntas virem com objetos:
    const handleAddPergunta = () => setFormData({
        ...formData,
        perguntas: [...formData.perguntas, {
            // ✅ MUDOU AQUI TAMBÉM
            id: 'n-' + Date.now(),
            texto: '',
            voto_direto: false,
            opcoes: [{ texto: '', cor: '#22C55E' }, { texto: '', cor: '#3B82F6' }],
            multipla_escolha: false,
            max_escolhas: 1

        }]
    });



    const handleRemoveOpcao = (pId, oIdx) => setFormData({
        ...formData,
        perguntas: formData.perguntas.map(p => p.id === pId ? { ...p, opcoes: p.opcoes.filter((_, i) => i !== oIdx) } : p)
    });

    const salvar = async () => {
        try {
            // 1. Validações de segurança
            if (user.tipo === 'super_admin' && !empresaAlvo) {
                return mostrarToast("Por favor, selecione uma empresa.", 'erro');
            }
            if (!formData.titulo.trim()) {
                return mostrarToast("O título da votação é obrigatório.", 'erro');
            }
            if (!formData.dataInicio || !formData.dataFim) {
                return mostrarToast("Defina as datas de início e término.", 'erro');
            }

            // 2. Prepara e Limpa as Perguntas (Pautas)
            // Filtramos pautas que não tem texto para não sujar o banco
            const perguntasParaEnviar = formData.perguntas
                .filter(p => p.texto && p.texto.trim() !== "")
                .map(p => ({
                    id: p.id,
                    texto: p.texto,
                    voto_direto: !!p.voto_direto,
                    multipla_escolha: !!p.multipla_escolha,
                    max_escolhas: p.multipla_escolha ? (parseInt(p.max_escolhas, 10) || 1) : 1,
                    // Garante que as opções também não estejam vazias
                    opcoes: p.opcoes.filter(op => op.texto && op.texto.trim() !== "")
                }));

            if (perguntasParaEnviar.length === 0) {
                return mostrarToast("Adicione pelo menos uma pergunta com texto.", 'erro');
            }

            // 3. Monta o pacote final de forma explícita
            const pacoteFinal = {
                titulo: formData.titulo,
                descricao: formData.descricao,
                dataInicio: formData.dataInicio,
                dataFim: formData.dataFim,
                modoCalculo: formData.modoCalculo,
                casasDecimais: formData.casasDecimais,
                sigilosa: formData.sigilosa,
                meetUrl: formData.meetUrl,
                perguntas: perguntasParaEnviar, // O array processado
                empresaIdAlvo: user.tipo === 'super_admin' ? empresaAlvo : user.empresa_id
            };

            const url = formData.id ? `http://localhost:3000/auth/votos/${formData.id}` : 'http://localhost:3000/auth/voto/criar';

            const res = await fetch(url, {
                method: formData.id ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(pacoteFinal) // Enviamos o pacote limpo
            });

            if (res.ok) {
                const data = await res.json();

                // Upload do Edital se houver
                if (arquivoEdital) {
                    const idParaUpload = formData.id || data.id;
                    await fazerUploadEdital(idParaUpload);
                }

                mostrarToast("Votação salva com sucesso!", 'sucesso');
                setTimeout(() => {
                    if (carregarDados) carregarDados();
                    navigate('/dashboard');
                }, 1500);
            } else {
                const erroData = await res.json();
                mostrarToast(erroData.error || "Erro ao salvar.", 'erro');
            }
        } catch (e) {
            console.error("Erro no fetch:", e);
            mostrarToast("Erro de conexão com o servidor.", 'erro');
        }
    };
    return (
        <div className="animate-fade-in flex flex-col items-center text-white text-center font-sans font-bold">
            <div className="w-full mb-12 flex justify-between items-end text-left">
                <div>
                    <h2 className="text-4xl font-bold">{formData.id ? 'Editar Votação' : 'Nova Votação'}</h2>
                    <p className="text-gray-400 text-sm mt-1 uppercase tracking-widest font-sans">{step === 1 ? 'Configurações' : 'Pautas'}</p>
                </div>
                <div className="flex gap-2">
                    <div className={`w-2 h-2 rounded-full ${step === 1 ? 'bg-orange-500' : 'bg-white/20'}`} />
                    <div className={`w-2 h-2 rounded-full ${step === 2 ? 'bg-orange-500' : 'bg-white/20'}`} />
                </div>
            </div>

            <div className="w-full max-w-4xl bg-white/5 border border-white/10 rounded-[2.5rem] p-12 shadow-2xl text-left font-bold font-sans">
                {step === 1 ? (
                    <div className="space-y-8">
                        {user.tipo === 'super_admin' && (
                            <select
                                value={empresaAlvo}
                                onChange={e => setEmpresaAlvo(e.target.value)}
                                className="w-full bg-[#111936]/40 border border-white/5 rounded-2xl p-5 outline-none font-bold text-white/80 appearance-none cursor-pointer hover:bg-[#111936]/60 transition-all focus:border-blue-500/30"
                            >
                                <option value="" className="bg-[#111936] text-gray-400">Escolha a Empresa</option>
                                {empresas.map(emp => (
                                    <option key={emp.id} value={emp.id} className="bg-[#111936] text-white/90">
                                        {emp.nome}
                                    </option>
                                ))}
                            </select>
                        )}

                        <input type="text" value={formData.titulo} onChange={e => setFormData({ ...formData, titulo: e.target.value })} placeholder="Título da Votação" className="w-full bg-[#111936]/50 border border-white/10 rounded-2xl p-5 outline-none font-bold text-white" />
                        <textarea value={formData.descricao} onChange={e => setFormData({ ...formData, descricao: e.target.value })} placeholder="Descrição" className="w-full bg-[#111936]/50 border border-white/10 rounded-2xl p-5 h-24 outline-none resize-none font-bold text-white" />
                        {/* 🛠️ NOVO: ÁREA DO GOOGLE MEET */}
                        <div className="w-full bg-[#111936]/30 border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-4">
                            <div className="flex items-center gap-3 w-full md:w-auto">
                                <div className="p-3 bg-red-500/20 text-red-400 rounded-xl shrink-0">
                                    <Video size={24} />
                                </div>
                                <div className="text-left w-full">
                                    <p className="text-sm font-bold text-white">Videoconferência Oficial</p>
                                    {formData.meetUrl ? (
                                        <a href={formData.meetUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-blue-400 uppercase tracking-widest font-black hover:underline">{formData.meetUrl}</a>
                                    ) : (
                                        <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">Nenhuma sala vinculada</p>
                                    )}
                                </div>
                            </div>

                            {!formData.meetUrl ? (
                                <button
                                    type="button"
                                    onClick={gerarLinkMeet}
                                    className="w-full md:w-auto bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shrink-0"
                                >
                                    Gerar Sala no Meet
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setFormData(prev => ({ ...prev, meetUrl: '' }))}
                                    className="w-full md:w-auto bg-white/5 text-gray-400 border border-white/10 hover:bg-red-500 hover:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0"
                                >
                                    Remover Sala
                                </button>
                            )}
                        </div>

                        {/* 🛠️ NOVO: ÁREA DE UPLOAD DO EDITAL */}
                        <div className="w-full bg-[#111936]/30 border border-dashed border-white/20 hover:border-blue-500/50 transition-colors rounded-2xl p-5 relative overflow-hidden group">
                            <input
                                type="file"
                                accept="application/pdf"
                                onChange={(e) => setArquivoEdital(e.target.files[0])}
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <div className="flex flex-col items-center justify-center gap-2 pointer-events-none">
                                <div className={`p-3 rounded-full transition-colors ${arquivoEdital || formData.edital_url ? 'bg-blue-500/20 text-blue-400' : 'bg-white/5 text-gray-500 group-hover:text-blue-400 group-hover:bg-blue-500/10'}`}>
                                    <Paperclip size={24} />
                                </div>
                                <span className="text-sm font-bold text-white">
                                    {arquivoEdital ? arquivoEdital.name : (formData.edital_url ? 'Edital Atual Anexado. Clique para trocar.' : 'Anexar Edital da Assembleia (PDF)')}
                                </span>
                                <span className="text-[10px] uppercase tracking-widest text-gray-500">Tamanho máximo: 10MB</span>
                            </div>
                        </div>

                        <div className="flex gap-4 bg-[#111936]/50 p-2 rounded-2xl border border-white/10">
                            <button type="button" onClick={() => setFormData({ ...formData, modoCalculo: 'unidade' })} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${formData.modoCalculo === 'unidade' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>Por Unidade</button>
                            <button type="button" onClick={() => setFormData({ ...formData, modoCalculo: 'fracao' })} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${formData.modoCalculo === 'fracao' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>Por Fração</button>
                        </div>

                        {formData.modoCalculo === 'fracao' && (
                            <div className="flex flex-col gap-2 animate-in fade-in slide-in-from-top-2">
                                <label className="text-[10px] uppercase text-gray-500 ml-2 font-black tracking-widest">Precisão da Fração</label>
                                <select
                                    value={formData.casasDecimais}
                                    onChange={e => setFormData({ ...formData, casasDecimais: parseInt(e.target.value) })}
                                    className="w-full bg-[#111936]/50 border border-white/10 rounded-2xl p-5 outline-none font-bold text-white cursor-pointer hover:bg-[#111936]/80 transition-all"
                                >
                                    <option value={2} className="bg-[#111936]">2 Casas (Ex: 0,12)</option>
                                    <option value={4} className="bg-[#111936]">4 Casas (Ex: 0,1234)</option>
                                    <option value={6} className="bg-[#111936]">6 Casas (Ex: 0,123456)</option>
                                </select>
                            </div>
                        )}

                        <div onClick={() => setFormData({ ...formData, sigilosa: !formData.sigilosa })} className={`flex items-center justify-between p-5 rounded-2xl border cursor-pointer transition-all ${formData.sigilosa ? 'bg-red-500/10 border-red-500/40 shadow-[0_0_15px_rgba(239,68,68,0.1)]' : 'bg-[#111936]/50 border-white/10'}`}>
                            <div className="flex items-center gap-3">
                                <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${formData.sigilosa ? 'bg-red-500 border-red-400' : 'border-white/20'}`}>{formData.sigilosa && <CheckCircle size={14} className="text-white" />}</div>
                                <div className="text-left"><p className={`text-xs font-bold uppercase tracking-wider ${formData.sigilosa ? 'text-red-400' : 'text-white'}`}>Votação Sigilosa</p><p className="text-[9px] text-gray-500 uppercase font-bold tracking-tighter">Omitir a escolha do morador nos logs de auditoria</p></div>
                            </div>
                            {formData.sigilosa ? <Lock size={18} className="text-red-400 animate-pulse" /> : <Eye size={18} className="text-gray-400" />}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8 font-sans">
                            <div className="flex flex-col gap-2">
                                <label className="text-[10px] uppercase text-gray-500 ml-2">Início</label>
                                <input type="datetime-local" value={formData.dataInicio} onChange={e => setFormData({ ...formData, dataInicio: e.target.value })} className="w-full bg-[#111936]/50 border border-white/10 rounded-2xl p-5 text-white font-bold" />
                            </div>
                            <div className="flex flex-col gap-2">
                                <label className="text-[10px] uppercase text-gray-500 ml-2">Término</label>
                                <input type="datetime-local" value={formData.dataFim} onChange={e => setFormData({ ...formData, dataFim: e.target.value })} className="w-full bg-[#111936]/50 border border-white/10 rounded-2xl p-5 text-white font-bold" />
                            </div>
                        </div>
                        <button onClick={() => setStep(2)} className="w-full bg-gradient-to-r from-orange-400 to-red-600 py-4 rounded-2xl font-bold uppercase transition-all">Próximo Passo: Configurar Pautas</button>
                    </div>
                ) : (
                    <div className="space-y-6 md:space-y-8 font-sans">
                        {formData.perguntas.map((p, idx) => (
                            <div key={p.id} className="bg-white/5 p-5 md:p-8 rounded-[2rem] border border-white/10 relative text-white">

                                {/* 🛠️ AQUI FOI ADICIONADA A LIXEIRA ALINHADA AO TÍTULO */}
                                <div className="flex justify-between items-center mb-2">
                                    <label className="text-[10px] uppercase text-blue-400 ml-1 block">Pergunta {idx + 1}</label>

                                    {/* Só mostra a lixeira se houver mais de 1 pergunta no total */}
                                    {formData.perguntas.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const novasPerguntas = formData.perguntas.filter(perg => perg.id !== p.id);
                                                setFormData({ ...formData, perguntas: novasPerguntas });
                                            }}
                                            className="text-gray-500 hover:text-red-500 transition-colors p-1"
                                            title="Excluir esta pergunta"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    )}
                                </div>
                                {/* 🛠️ FIM DA ADIÇÃO */}

                                <input
                                    type="text"
                                    value={p.texto}
                                    onChange={e => { const n = [...formData.perguntas]; n[idx].texto = e.target.value; setFormData({ ...formData, perguntas: n }); }}
                                    placeholder="Digite a pergunta aqui..."
                                    className="w-full bg-white/5 border border-white/10 rounded-xl p-4 mb-4 outline-none font-bold text-white"
                                />

                                <div className="flex flex-col items-start gap-4 mb-6 p-5 bg-[#111936]/30 rounded-2xl border border-white/5">

                                    {/* CHECKBOX 1: MÚLTIPLA ESCOLHA */}
                                    <label className="flex items-center gap-3 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={p.multipla_escolha || false}
                                            onChange={e => {
                                                const n = [...formData.perguntas];
                                                n[idx].multipla_escolha = e.target.checked;
                                                // REMOVIDO: a trava que desativava o voto direto
                                                if (!e.target.checked) n[idx].max_escolhas = 1;
                                                setFormData({ ...formData, perguntas: n });
                                            }}
                                            className="w-5 h-5 accent-blue-600 rounded cursor-pointer"
                                        />
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 group-hover:text-blue-400 transition-colors">
                                            Permitir Múltipla Escolha
                                        </span>
                                    </label>

                                    {p.multipla_escolha && (
                                        <div className="flex items-center gap-4 pl-8 animate-in fade-in slide-in-from-top-1">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Quantidade:</span>
                                            <input
                                                type="number"
                                                min="1"
                                                max={p.opcoes.length}
                                                value={p.max_escolhas || 1}
                                                onChange={e => {
                                                    const n = [...formData.perguntas];
                                                    n[idx].max_escolhas = parseInt(e.target.value) || 1;
                                                    setFormData({ ...formData, perguntas: n });
                                                }}
                                                className="w-16 bg-[#111936] border border-white/10 rounded-xl p-2 text-center text-white font-black outline-none focus:border-blue-500"
                                            />
                                        </div>
                                    )}

                                    {/* LINHA DIVISORA DISCRETA */}
                                    <div className="w-full h-px bg-white/5 my-1"></div>

                                    {/* CHECKBOX 2: VOTO DIRETO */}
                                    <label className="flex items-center gap-3 cursor-pointer group">
                                        <input
                                            type="checkbox"
                                            checked={p.voto_direto || false}
                                            onChange={e => {
                                                const n = [...formData.perguntas];
                                                n[idx].voto_direto = e.target.checked;
                                                // REMOVIDO: a trava que desativava a múltipla escolha
                                                setFormData({ ...formData, perguntas: n });
                                            }}
                                            className="w-5 h-5 accent-orange-500 rounded cursor-pointer shrink-0"
                                        />
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 group-hover:text-orange-400 transition-colors">
                                            Ativar Voto Direto
                                        </span>
                                    </label>
                                </div>

                                <div className="space-y-3">
                                    <label className="text-[10px] uppercase text-gray-500 ml-1 block">Opções de Resposta</label>
                                    {p.opcoes.map((op, oIdx) => (
                                        <div key={oIdx} className="flex gap-2 sm:gap-3 items-center">
                                            <input
                                                type="color"
                                                value={op.cor || '#3B82F6'}
                                                onChange={e => {
                                                    const n = [...formData.perguntas];
                                                    n[idx].opcoes[oIdx].cor = e.target.value;
                                                    setFormData({ ...formData, perguntas: n });
                                                }}
                                                className="w-10 h-10 rounded-lg border border-white/10 bg-transparent cursor-pointer p-0 overflow-hidden shrink-0"
                                            />
                                            <input
                                                value={op.texto}
                                                onChange={e => {
                                                    const n = [...formData.perguntas];
                                                    n[idx].opcoes[oIdx].texto = e.target.value;
                                                    setFormData({ ...formData, perguntas: n });
                                                }}
                                                type="text"
                                                placeholder={`Opção ${oIdx + 1}`}
                                                className="flex-1 bg-[#111936]/50 border border-white/5 rounded-xl p-3 outline-none font-bold text-white min-w-0"
                                            />
                                            <button type="button" onClick={() => handleRemoveOpcao(p.id, oIdx)} className="p-2 text-gray-500 hover:text-red-500 transition-colors shrink-0">
                                                <X size={18} />
                                            </button>
                                        </div>
                                    ))}
                                    <button type="button" onClick={() => handleAddOpcao(p.id)} className="text-blue-400 font-bold text-[10px] mt-6 hover:text-blue-300 transition-colors uppercase tracking-[0.15em] w-full sm:w-auto text-left block">
                                        + ADICIONAR OPÇÃO
                                    </button>
                                </div>
                            </div>
                        ))}

                        <button onClick={handleAddPergunta} className="w-full py-4 border-2 border-dashed border-white/10 rounded-2xl text-gray-500 font-bold hover:text-white uppercase font-sans transition-colors hover:border-white/30">
                            + ADICIONAR PERGUNTA
                        </button>

                        <div className="flex flex-col-reverse sm:flex-row justify-between items-center pt-6 gap-4 sm:gap-0">
                            <button onClick={() => setStep(1)} className="text-gray-400 uppercase font-bold text-[11px] hover:text-white transition-colors w-full sm:w-auto text-center py-2 sm:py-0">
                                Voltar para Configurações
                            </button>
                            <button onClick={salvar} className="bg-blue-600 px-6 sm:px-12 py-4 rounded-2xl font-bold shadow-xl uppercase hover:bg-blue-500 transition-all w-full sm:w-auto text-center text-xs sm:text-sm">
                                {formData.id ? 'Salvar Alterações' : 'Finalizar'}
                            </button>
                        </div>
                        {toast.visivel && (
                            <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[9999] animate-fade-in animate-slide-up">
                                <div className={`glass-premium flex items-center gap-3 px-8 py-4 rounded-2xl border shadow-2xl ${toast.tipo === 'sucesso' ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                                    {toast.tipo === 'sucesso' ? <CheckCircle size={20} className="text-green-400" /> : <AlertCircle size={20} className="text-red-400" />}
                                    <span className={`text-sm font-black uppercase tracking-widest ${toast.tipo === 'sucesso' ? 'text-green-50' : 'text-red-50'}`}>
                                        {toast.mensagem}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                )}
            </div>
        </div>
    );
};

const TelaAuditoria = () => {
    const [logs, setLogs] = useState([]);
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    const carregarLogs = async () => {
        try {
            const res = await fetch(`http://localhost:3000/auth/auditoria?t=${Date.now()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const novosDados = await res.json();
                setLogs(novosDados); // Removemos o JSON.stringify. Agora a tela atualiza na marra!
            }
        } catch (e) {
            console.error("Erro ao atualizar auditoria");
        }
    };

    useEffect(() => {
        carregarLogs();
        const intervalo = setInterval(() => {
            carregarLogs();
        }, 5000);
        return () => clearInterval(intervalo);
    }, []);

    const getCorAcao = (acao) => {
        if (acao === 'LOGIN') return 'text-blue-400';
        if (acao === 'VOTO_REGISTRADO') return 'text-green-400'; // Voto novo = Verde
        if (acao === 'VOTO_ALTERADO') return 'text-yellow-400';  // Voto alterado = Amarelo
        if (acao === 'HISTORICO_VOTO') return 'text-purple-400';
        if (acao.includes('ALTERAR') || acao.includes('ENCERRAR') || acao.includes('EXCLUIR')) return 'text-orange-400';
        return 'text-gray-400';
    };

    return (
        <div className="animate-fade-in space-y-8 text-white">
            <div className="flex justify-between items-end">
                <div className="text-left">
                    <h2 className="text-4xl font-bold tracking-tighter text-white">Auditoria & Histórico</h2>
                    <p className="text-gray-400 text-sm uppercase tracking-widest font-bold">Monitoramento em Tempo Real</p>
                </div>
                <button onClick={carregarLogs} className="bg-white/5 border border-white/10 px-6 py-3 rounded-xl hover:bg-white/10 transition-all text-xs font-bold uppercase flex items-center gap-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    Atualizar Lista
                </button>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl md:rounded-[2.5rem] overflow-hidden shadow-2xl">
                <div className="overflow-x-auto custom-scrollbar pb-2">
                    <table className="w-full min-w-[800px] text-left text-[11px] border-collapse">
                        <thead>
                            <tr className="bg-white/5 text-gray-500 font-black uppercase tracking-widest border-b border-white/10">
                                <th className="p-6">Data/Hora</th>
                                <th className="p-6">Usuário</th>
                                <th className="p-6">Unidade/Bloco</th>
                                <th className="p-6">Ação</th>
                                <th className="p-6">Detalhes</th>
                                <th className="p-6">IP/Origem</th>

                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {logs.map((log, idx) => (
                                <tr key={idx} className="hover:bg-white/[0.02] transition-colors group">
                                    <td className="p-6 text-gray-400 font-medium">{new Date(log.created_at).toLocaleString('pt-BR')}</td>
                                    <td className="p-6 text-white font-bold">{log.usuario_nome || 'Sistema'}</td>
                                    <td className="p-6 text-blue-400 font-bold">{log.unidade ? `${log.unidade} - ${log.bloco}` : '-'}</td>
                                    <td className={`p-6 font-black ${getCorAcao(log.acao)}`}>{log.acao}</td>
                                    <td className="p-6 text-gray-500 italic max-w-md truncate" title={log.detalhes}>{log.detalhes}</td>
                                    <td className="p-6 text-blue-500/50 font-mono">{log.ip_address}</td>

                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

const VisaoGeral = ({
    user, filtro, limparFiltros, listaVotacoes, selecionadaId,
    setSelecionadaId, votacaoSelecionada, alterarStatusPergunta,
    carregarDados, cores, agora, token, tipoGrafico, setTipoGrafico,
    selecoesGlobais, setSelecoesGlobais, handleEncerrarVotacao, toggleGrafico,
    navigate, gerarPDFComprovante,
    setModalEncerrar,
    salvarConfigQuorum
}) => {
    // 1. NOVO: Determina qual logo mostrar no cabeçalho (da selecionada ou da primeira da lista)
    const logoUrlAtual = votacaoSelecionada?.logo_url || (listaVotacoes.length > 0 ? listaVotacoes[0].logo_url : null);

    const [mapaAbertoId, setMapaAbertoId] = useState(null);
    const [perguntaMapaTexto, setPerguntaMapaTexto] = useState('');

    const [modalExclusao, setModalExclusao] = useState({ aberto: false, idVota: null });
    const [modalPauta, setModalPauta] = useState({ aberto: false, idPauta: null });

    // --- NOVOS ESTADOS PARA A JANELA DE LOGADOS ---
    const [modalLogados, setModalLogados] = useState(false);
    const [listaLogados, setListaLogados] = useState([]);
    const [carregandoLogados, setCarregandoLogados] = useState(false);

    const abrirListaLogados = async (votacaoId) => {
        setModalLogados(true);
        setCarregandoLogados(true);
        try {
            const res = await fetch(`http://localhost:3000/auth/votos/${votacaoId}/logados`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) setListaLogados(await res.json());
        } catch (e) { console.error(e); }
        finally { setCarregandoLogados(false); }
    };
    // ----------------------------------------------

    return React.useMemo(() => (
        <div className="text-white space-y-8 text-center font-sans font-bold">
            <header className="flex flex-row justify-between items-center gap-2 mb-8 w-full overflow-hidden">
                {/* LADO ESQUERDO: LOGO + TÍTULO */}
                <div className="flex items-center gap-2 md:gap-6 min-w-0 flex-1">
                    {logoUrlAtual && (
                        <div className="w-10 h-10 md:w-20 md:h-20 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center overflow-hidden shrink-0 shadow-xl">
                            <img src={logoUrlAtual} alt="Logo" className="w-full h-full object-contain p-1.5" />
                        </div>
                    )}
                    <div className="text-left min-w-0">
                        <h2 className="text-xl md:text-4xl font-bold tracking-tighter text-white truncate">Dashboard</h2>
                        <p className="text-gray-400 uppercase text-[7px] md:text-[10px] tracking-widest leading-none truncate">
                            {user.tipo === 'votante' ? 'Portal do Morador' : 'Monitoramento Real'}
                        </p>
                    </div>
                </div>

                {/* LADO DIREITO: CARD DE PERFIL ULTRA COMPACTO */}
                <div className="flex items-center gap-2 bg-[#1e293b]/50 p-1.5 md:p-3 rounded-xl md:rounded-2xl border border-white/10 shadow-2xl shrink-0 max-w-[45%] md:max-w-none">
                    {/* Avatar menor no mobile */}
                    <div className={`w-8 h-8 md:w-12 md:h-12 rounded-lg md:rounded-xl flex items-center justify-center text-[10px] md:text-[12px] font-bold shadow-lg shrink-0 ${user.tipo === 'votante' ? 'bg-blue-600 text-white' : 'bg-emerald-500 text-[#050A18]'
                        }`}>
                        {user.tipo === 'votante' ? 'MOR' : 'ADM'}
                    </div>

                    {/* Textos: Nome e Cargo (Nome corta com ... se for muito grande) */}
                    <div className="flex flex-col items-start min-w-0 overflow-hidden">
                        <span className="text-[11px] md:text-base font-black text-white leading-tight truncate w-full">
                            {user.nome || 'Usuário'}
                        </span>
                        <span className={`text-[7px] md:text-[9px] font-bold uppercase tracking-wider px-1 rounded-sm mt-0.5 truncate w-full ${user.tipo === 'votante' ? 'bg-blue-500/10 text-blue-300' : 'bg-emerald-500/10 text-emerald-400'
                            }`}>
                            {user.tipo === 'super_admin' ? 'Global' : user.tipo === 'admin' ? 'Gestor' : 'Morador'}
                        </span>
                    </div>
                </div>
            </header>

            {/* LISTA DE VOTAÇÕES DISPONÍVEIS */}
            <div className="my-8">
                <div className="bg-[#1C2A5E]/40 p-3 md:p-4 rounded-xl border border-white/5 flex justify-between items-center text-white shadow-lg mb-4">
                    <span className="text-[10px] font-bold uppercase tracking-widest font-sans">Votações Disponíveis</span>
                    <button onClick={() => setSelecionadaId(null)} className="text-[10px] font-bold uppercase text-gray-500 hover:text-white transition-colors font-sans">× Ver Todas</button>
                </div>

                <div className="flex flex-col gap-4">
                    {listaVotacoes.map(v => (
                        <div
                            key={v.id}
                            onClick={() => setSelecionadaId(v.id)}
                            className={`bg-[#1C2A5E]/40 p-4 md:p-6 rounded-2xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0 group cursor-pointer transition-all ${selecionadaId === v.id ? 'border-blue-500 bg-blue-600/10 shadow-[0_0_20px_rgba(59,130,246,0.15)]' : 'border-white/5 hover:bg-white/5'}`}
                        >
                            <div className="flex items-center gap-3 md:gap-5 text-left text-white font-bold w-full md:w-auto">
                                {v.logo_url ? (
                                    <div className="w-12 h-12 md:w-20 md:h-20 bg-[#111936] rounded-md overflow-hidden border border-white/10 flex items-center justify-center shrink-0">
                                        <img src={v.logo_url} alt="Logo" className="w-full h-full object-contain p-2" />
                                    </div>
                                ) : (
                                    <div className="w-20 h-20 bg-white/5 rounded-md border border-white/10 flex items-center justify-center shrink-0">
                                        <Building size={32} className="text-gray-500" />
                                    </div>
                                )}
                                <div className="flex flex-col gap-1">
                                    {/* Nome do Condomínio (Aumentado para destaque) */}
                                    <h4 className="font-bold text-xl md:text-2xl font-sans tracking-tight text-white">
                                        {v.empresa_nome || 'Empresa'}
                                    </h4>

                                    {/* 🛠️ Título da Pauta: Aumentado de 10px para 13px e com cor de alto contraste */}
                                    <p className="text-[11px] md:text-[13px] text-blue-300/90 font-semibold uppercase tracking-[0.15em] font-sans">
                                        {v.titulo}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {/* COMPROVANTE PARA VOTAÇÃO ATIVA */}
                                {user.tipo === 'votante' && v.status === 'ativa' && (
                                    <div className="flex flex-col items-end gap-1 px-5 py-2.5 bg-white/10 border border-white/20 rounded-2xl shadow-lg">
                                        <span className="text-[10px] text-blue-400 font-black uppercase tracking-[0.15em]">Término da Votação</span>
                                        <div className="flex items-center gap-2 text-white">
                                            <StopCircle size={14} className="text-red-500" />
                                            <span className="text-[12px] font-black">{v.data_fim ? new Date(v.data_fim).toLocaleString('pt-BR') : '--'}</span>
                                        </div>
                                    </div>
                                )}

                                {/* >>> ALTERAÇÃO AQUI: COMPROVANTE PARA VOTAÇÃO ENCERRADA <<< */}
                                {user.tipo === 'votante' && v.status === 'encerrada' && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            gerarPDFComprovante(v.id, v.titulo);
                                        }}
                                        className="flex items-center justify-center gap-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white px-6 py-3 rounded-xl transition-all font-black text-[10px] uppercase tracking-widest shadow-xl"
                                    >
                                        <FileText size={18} />
                                        Baixar Comprovante
                                    </button>
                                )}

                                {user.tipo !== 'votante' && (
                                    <div className="flex items-center gap-2">

                                        {/* Lápis de Edição: Aparece se estiver Ativa ou Pendente (Agendada) */}
                                        {(v.status === 'ativa' || v.status === 'pendente') && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    navigate('/dashboard/novo', { state: { editData: v } });
                                                }}
                                                className="text-blue-400 hover:bg-blue-500/20 p-2 rounded-lg transition-all"
                                                title="Editar Votação"
                                            >
                                                <Pencil size={18} />
                                            </button>
                                        )}

                                        {/* Botão de Encerrar (Stop): Faz sentido apenas para ativas */}
                                        {v.status === 'ativa' && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setModalEncerrar({ aberto: true, idVota: v.id });
                                                }}
                                                className="text-yellow-500 hover:bg-yellow-500/20 p-2 rounded-lg transition-all"
                                                title="Encerrar Votação"
                                            >
                                                <StopCircle size={18} />
                                            </button>
                                        )}

                                        {/* Botão de Excluir: Sempre aparece */}
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setModalExclusao({ aberto: true, idVota: v.id }); // Abre o nosso modal moderno
                                            }}
                                            className="text-red-500/40 hover:text-red-600 transition-colors p-2"
                                            title="Excluir Votação"
                                        >
                                            <Trash2 size={18} />
                                        </button>

                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ========================================================= */}
            {/* MASTER CARD 1: APENAS ÁREA DE VOTAÇÃO E PAUTAS            */}
            {/* ========================================================= */}
            {votacaoSelecionada && votacaoSelecionada.perguntas && votacaoSelecionada.perguntas.some(p => p.status !== 'encerrada') && (
                <div className="bg-[#1C2A5E]/40 p-4 md:p-12 rounded-3xl md:rounded-[3.5rem] border border-white/5 shadow-2xl text-center font-bold w-full overflow-hidden">
                    <div className="flex justify-between items-center mb-10 font-bold">
                        <div className="flex flex-col gap-3 text-left">
                            <p className="text-[#22C55E] text-sm font-bold uppercase tracking-tighter">
                                {filtro.filtroStatus === 'encerrada' ? 'Histórico:' : 'Painel de Votação:'} {votacaoSelecionada ? votacaoSelecionada.titulo : 'Selecione uma urna'}
                            </p>

                            {votacaoSelecionada && (
                                <div className="flex flex-col gap-2">
                                    {filtro.filtroStatus === 'encerrada' && (
                                        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest bg-white/5 w-fit px-3 py-1 rounded-lg border border-white/5">
                                            Realizada em: {new Date(votacaoSelecionada.data_inicio).toLocaleDateString('pt-BR')}
                                        </span>
                                    )}
                                    {filtro.filtroStatus !== 'encerrada' && (
                                        <button
                                            onClick={() => abrirListaLogados(votacaoSelecionada.id)}
                                            className="bg-white/5 hover:bg-blue-600/20 px-3 py-1 rounded-lg border border-white/10 hover:border-blue-500/50 flex items-center gap-2 cursor-pointer transition-all group shadow-lg"
                                            title="Ver lista de moradores online"
                                        >
                                            <span className="text-[9px] text-gray-500 group-hover:text-blue-300 uppercase font-black transition-colors">Usuários Logados:</span>
                                            <span className="text-[10px] text-blue-400 group-hover:text-white font-black">{votacaoSelecionada.total_logados || 0}</span>
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                        {/* 🛠️ NOVO: BOTÃO DE EDITAL DO MORADOR */}
                        {votacaoSelecionada?.edital_url && (
                            <a
                                href={votacaoSelecionada.edital_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500 hover:text-white text-blue-400 px-4 py-2 rounded-xl transition-all shadow-lg shrink-0 group"
                            >
                                <FileText size={16} className="group-hover:animate-pulse" />
                                <span className="text-[10px] font-black uppercase tracking-widest hidden sm:block">Ver Edital</span>
                            </a>
                        )}

                        {/* 🛠️ NOVO: BOTÃO ENTRAR NO MEET (Fica piscando para chamar atenção) */}
                        {votacaoSelecionada?.meet_url && votacaoSelecionada.status === 'ativa' && (
                            <a
                                href={votacaoSelecionada.meet_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-4 md:px-6 py-2 rounded-xl transition-all shadow-[0_0_20px_rgba(220,38,38,0.5)] shrink-0 group animate-pulse hover:animate-none"
                            >
                                <Video size={16} className="group-hover:scale-110 transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest hidden sm:block">Videoconferência</span>
                            </a>
                        )}
                    </div>



                    {votacaoSelecionada ? (
                        agora < new Date(votacaoSelecionada.data_inicio) ? (
                            <div className="py-20 flex flex-col items-center justify-center space-y-4">
                                <div className="w-16 h-16 bg-orange-500/10 border border-orange-500/20 rounded-full flex items-center justify-center text-orange-500">
                                    <StopCircle size={32} className="animate-pulse" />
                                </div>
                                <h3 className="text-xl font-black uppercase italic text-white tracking-tighter">Aguardando início da votação</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-12 font-bold font-sans">
                                {votacaoSelecionada.perguntas && votacaoSelecionada.perguntas.map((p, idx) => {
                                    const isAdmin = user.tipo !== 'votante';
                                    const isPautaEncerrada = p.status === 'encerrada';
                                    const mapaLiberado = p.liberar_mapa === true || String(p.liberar_mapa) === 'true';

                                    // Se a pauta estiver encerrada, ela não aparece no Card 1 (vai para o Card 2)
                                    if (p.status === 'encerrada') return null;

                                    return (
                                        <div key={`pauta-${p.id}-${idx}`} className="text-center space-y-4 md:space-y-6 p-4 md:p-8 bg-white/[0.02] rounded-2xl md:rounded-[3rem] border border-white/5 font-bold relative flex flex-col h-auto min-w-[100%] md:min-w-fit transition-all pb-6 md:pb-10 mx-auto w-full overflow-hidden">

                                            <div className="mt-12 w-full">
                                                {isAdmin ? (
                                                    /* VISÃO DO ADMINISTRADOR: Gerenciamento da Pauta */
                                                    <div className="py-6">
                                                        <span className="text-[10px] text-blue-400 font-black uppercase tracking-[0.2em] block mb-4">
                                                            Gerenciamento de Pauta
                                                        </span>
                                                        <p className="text-white text-3xl font-black uppercase tracking-[0.1em] leading-relaxed px-4">
                                                            {p.texto}
                                                        </p>

                                                        {/* 🛠️ INÍCIO DA ATIVAÇÃO JURÍDICA (Aparece apenas em pautas encerradas/histórico) */}
                                                        {(filtro.filtroStatus === 'encerrada' || votacaoSelecionada.status === 'encerrada') && (
                                                            <div className="flex flex-wrap gap-4 mt-6 p-4 bg-black/20 rounded-2xl border border-white/5 justify-center w-fit mx-auto shadow-inner">
                                                                <span className="w-full text-[10px] text-gray-500 font-bold uppercase tracking-widest text-center mb-1">
                                                                    Validação Jurídica no Relatório
                                                                </span>
                                                                <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-gray-300 cursor-pointer hover:text-white transition-colors bg-white/5 px-4 py-2 rounded-xl">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={p.exibir_51 || false}
                                                                        onChange={(e) => salvarConfigQuorum(p.id, 'exibir_51', e.target.checked)}
                                                                        className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                                                                    />
                                                                    Validar 51%
                                                                </label>
                                                                <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-gray-300 cursor-pointer hover:text-white transition-colors bg-white/5 px-4 py-2 rounded-xl">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={p.exibir_2_3 || false}
                                                                        onChange={(e) => salvarConfigQuorum(p.id, 'exibir_2_3', e.target.checked)}
                                                                        className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                                                                    />
                                                                    Validar 2/3
                                                                </label>
                                                            </div>
                                                        )}
                                                        {/* 🛠️ FIM DA ATIVAÇÃO JURÍDICA */}

                                                        {/* Botões de Ação para o Admin */}
                                                        <div className="flex justify-center gap-4 mt-8">
                                                            {p.status === 'pendente' && (
                                                                <button
                                                                    onClick={() => alterarStatusPergunta(p.id, 'liberada')}
                                                                    className="bg-green-600 hover:bg-green-500 px-8 py-3 rounded-2xl text-xs uppercase font-black"
                                                                >
                                                                    Liberar Votação
                                                                </button>
                                                            )}
                                                            {p.status === 'liberada' && (
                                                                <button
                                                                    onClick={() => alterarStatusPergunta(p.id, 'encerrada')}
                                                                    className="bg-red-600 hover:bg-red-500 px-8 py-3 rounded-2xl text-xs uppercase font-black"
                                                                >
                                                                    Encerrar Pauta
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => setModalPauta({ aberto: true, idPauta: p.id })}
                                                                className="bg-white/5 hover:bg-red-600/20 text-red-500 p-3 rounded-2xl border border-white/10 transition-all"
                                                                title="Excluir Pauta"
                                                            >
                                                                <Trash2 size={18} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    /* VISÃO DO VOTANTE: Interface de Voto */
                                                    <>
                                                        {(!p.status || p.status === 'pendente') && (
                                                            <div className="py-16">
                                                                <p className="text-xl text-gray-400 font-black uppercase tracking-widest italic opacity-50">
                                                                    Aguardando administrador liberar a votação...
                                                                </p>
                                                            </div>
                                                        )}

                                                        {p.status === 'liberada' && (
                                                            <>
                                                                <p className="text-white text-2xl font-black uppercase tracking-[0.1em] text-center mb-8 leading-relaxed">
                                                                    {p.texto}
                                                                </p>
                                                                <PautaVotacaoInline
                                                                    pergunta={p}
                                                                    votacaoId={votacaoSelecionada.id}
                                                                    carregarDados={carregarDados}
                                                                    token={token}
                                                                    selecoesGlobais={selecoesGlobais}
                                                                    setSelecoesGlobais={setSelecoesGlobais}
                                                                />
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                    ) : (
                        <div className="text-gray-500 py-20 italic font-bold uppercase tracking-widest text-xs">Selecione uma urna para monitorar</div>
                    )}

                </div>
            )}

            {/* ========================================================= */}
            {/* MASTER CARD 2: APENAS ÁREA DE GRÁFICOS E RESULTADOS       */}
            {/* ========================================================= */}
            {
                votacaoSelecionada && (agora >= new Date(votacaoSelecionada.data_inicio) || filtro.filtroStatus === 'encerrada') && (
                    // 1. TRAVA MESTRA: O card azul inteiro só aparece se for Admin, ou Histórico, ou se houver algo liberado
                    user.tipo !== 'votante' ||
                    filtro.filtroStatus === 'encerrada' ||
                    votacaoSelecionada.status === 'encerrada' ||
                    votacaoSelecionada.perguntas?.some(p =>
                        p.liberar_pizza === true || String(p.liberar_pizza) === 'true' ||
                        p.liberar_vertical === true || String(p.liberar_vertical) === 'true' ||
                        p.liberar_horizontal === true || String(p.liberar_horizontal) === 'true' ||
                        p.liberar_mapa === true || String(p.liberar_mapa) === 'true'
                    )
                ) && (
                    <div className="bg-[#1C2A5E]/40 p-12 rounded-[3.5rem] border border-blue-500/30 shadow-2xl text-center font-bold mt-8">
                        <div className="flex justify-between items-center mb-10 font-bold">
                            <div className="flex flex-col gap-3 text-left">
                                <p className="text-blue-400 text-sm font-bold uppercase tracking-tighter flex items-center gap-2">
                                    <BarChart3 size={20} /> Resultados Globais
                                </p>
                                {votacaoSelecionada && (votacaoSelecionada.status === 'encerrada' || filtro.filtroStatus === 'encerrada') && (
                                    <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest bg-white/5 w-fit px-3 py-1 rounded-lg border border-white/5 mt-2">
                                        Realizada em: {votacaoSelecionada.data_fim
                                            ? new Date(votacaoSelecionada.data_fim).toLocaleDateString('pt-BR')
                                            : 'Data não disponível'}
                                    </span>
                                )}
                            </div>


                        </div>

                        <div className="flex flex-col gap-12 font-bold font-sans">
                            {votacaoSelecionada.perguntas && votacaoSelecionada.perguntas.map((p, idx) => {
                                const totalPesos = p.opcoes.reduce((acc, op) => acc + Number(op.votos || 0), 0);
                                const totalVotantes = p.opcoes.reduce((acc, op) => acc + Number(op.qtd_votos || 0), 0);
                                const isAdmin = user.tipo !== 'votante';

                                const isPautaEncerrada = p.status === 'encerrada';

                                const pizzaLiberada = p.liberar_pizza === true || String(p.liberar_pizza) === 'true';
                                const verticalLiberada = p.liberar_vertical === true || String(p.liberar_vertical) === 'true';
                                const horizontalLiberada = p.liberar_horizontal === true || String(p.liberar_horizontal) === 'true';
                                const mapaLiberado = p.liberar_mapa === true || String(p.liberar_mapa) === 'true';

                                // --- LÓGICA DE EXIBIÇÃO INDEPENDENTE ---

                                // Se for ADMIN: Mostra APENAS o que o botão global 'tipoGrafico' mandar.
                                // Se for VOTANTE: Mostra de forma INDEPENDENTE tudo o que o admin marcou nos checkboxes.
                                // --- LÓGICA DE EXIBIÇÃO INDEPENDENTE ---

                                // Pega a escolha específica desta pergunta. Se não existir, o padrão é 'rosca'
                                const graficoAtual = typeof tipoGrafico === 'object' && tipoGrafico[p.id] ? tipoGrafico[p.id] : 'rosca';

                                const showPizza = isAdmin ? graficoAtual === 'rosca' : pizzaLiberada;
                                const showVertical = isAdmin ? graficoAtual === 'barras' : verticalLiberada;
                                const showHorizontal = isAdmin ? graficoAtual === 'horizontal' : horizontalLiberada;

                                // 2. Condição para mostrar este bloco específico: deve ter ao menos um gráfico liberado (INCLUINDO O MAPA)
                                const temGraficoLiberado = pizzaLiberada || verticalLiberada || horizontalLiberada || mapaLiberado;

                                // 3. SE NÃO TIVER NADA LIBERADO (E FOR VOTANTE), NÃO RENDERIZA NADA DESTA PAUTA AQUI
                                if (!isAdmin && !temGraficoLiberado) {
                                    return null;
                                }

                                return (
                                    <div key={`resultado-${p.id}-${idx}`} className="text-center space-y-4 md:space-y-6 p-4 md:p-8 bg-[#111936]/60 rounded-2xl md:rounded-[3rem] border border-white/5 font-bold relative flex flex-col h-auto transition-all pb-6 md:pb-10 mx-auto w-full shadow-inner overflow-hidden">


                                        <h3 className="text-[11px] text-blue-400 font-black uppercase tracking-[0.2em] text-left mb-3 flex items-center gap-2">
                                            <BarChart3 size={16} /> {isPautaEncerrada ? 'Resultado Final' : 'Resultado Parcial'}
                                        </h3>

                                        {/* TÍTULO DA PERGUNTA */}
                                        <p className="text-white text-2xl font-black uppercase tracking-[0.1em] text-left mb-8 leading-relaxed">
                                            {p.texto}
                                        </p>

                                        {/* PAINEL DO ADMIN: ESCOLHA DE GRÁFICO E LIBERAÇÃO */}
                                        {isAdmin && (
                                            <div className="flex flex-col gap-4 mb-10 p-5 bg-black/20 rounded-2xl border border-white/5 items-center">

                                                {/* BOTÕES DE ESCOLHA DE GRÁFICO DESTA PAUTA ESPECÍFICA */}
                                                <div className="flex flex-wrap justify-center bg-white/5 p-1 rounded-xl border border-white/10 font-bold w-full md:w-fit gap-1">
                                                    <button onClick={() => setTipoGrafico(prev => (typeof prev === 'string' ? { [p.id]: 'rosca' } : { ...prev, [p.id]: 'rosca' }))} className={`flex-1 md:flex-none px-2 md:px-4 py-2 rounded-lg text-[9px] md:text-[10px] font-black uppercase transition-all ${graficoAtual === 'rosca' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>Pizza</button>
                                                    <button onClick={() => setTipoGrafico(prev => (typeof prev === 'string' ? { [p.id]: 'barras' } : { ...prev, [p.id]: 'barras' }))} className={`flex-1 md:flex-none px-2 md:px-4 py-2 rounded-lg text-[9px] md:text-[10px] font-black uppercase transition-all ${graficoAtual === 'barras' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>Vertical</button>
                                                    <button onClick={() => setTipoGrafico(prev => (typeof prev === 'string' ? { [p.id]: 'horizontal' } : { ...prev, [p.id]: 'horizontal' }))} className={`flex-1 md:flex-none px-2 md:px-4 py-2 rounded-lg text-[9px] md:text-[10px] font-black uppercase transition-all ${graficoAtual === 'horizontal' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>Horizontal</button>
                                                </div>

                                                {/* CHECKBOXES DE LIBERAÇÃO PARA MORADORES */}
                                                <div className="flex flex-wrap gap-6 justify-center mt-2 border-t border-white/5 pt-4 w-full">
                                                    <span className="text-[10px] text-gray-500 font-black uppercase tracking-widest w-full text-center mb-2">Liberar para Moradores:</span>
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input type="checkbox" checked={pizzaLiberada} onChange={() => toggleGrafico(p.id, 'liberar_pizza', pizzaLiberada, p)} className="w-5 h-5 accent-blue-600 rounded" />
                                                        <span className="text-xs font-bold text-gray-300">Pizza</span>
                                                    </label>
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input type="checkbox" checked={verticalLiberada} onChange={() => toggleGrafico(p.id, 'liberar_vertical', verticalLiberada, p)} className="w-5 h-5 accent-blue-600 rounded" />
                                                        <span className="text-xs font-bold text-gray-300">Vertical</span>
                                                    </label>
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input type="checkbox" checked={horizontalLiberada} onChange={() => toggleGrafico(p.id, 'liberar_horizontal', horizontalLiberada, p)} className="w-5 h-5 accent-blue-600 rounded" />
                                                        <span className="text-xs font-bold text-gray-300">Horizontal</span>
                                                    </label>
                                                    {/* MAPA DE UNIDADES SÓ APARECE AQUI */}
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input
                                                            type="checkbox"
                                                            checked={mapaLiberado}
                                                            onChange={() => toggleGrafico(p.id, 'liberar_mapa', p.liberar_mapa, p)}
                                                            className="w-5 h-5 accent-green-600 rounded"
                                                        />
                                                        <span className="text-xs font-bold text-gray-300">Mapa de Unidades</span>
                                                    </label>
                                                </div>

                                                {/* 👇👇👇 NOVO: CHECKBOXES DE QUÓRUM JURÍDICO 👇👇👇 */}
                                                {(filtro.filtroStatus === 'encerrada' || votacaoSelecionada.status === 'encerrada') && (
                                                    <div className="flex flex-wrap gap-6 justify-center mt-2 border-t border-white/5 pt-4 w-full">
                                                        <span className="text-[10px] text-blue-400 font-black uppercase tracking-widest w-full text-center mb-2">Validação Jurídica (Carimba o Relatório):</span>
                                                        <label className="flex items-center gap-2 cursor-pointer group">
                                                            <input
                                                                type="checkbox"
                                                                checked={p.exibir_51 || false}
                                                                onChange={(e) => salvarConfigQuorum(p.id, 'exibir_51', e.target.checked)}
                                                                className="w-5 h-5 accent-blue-600 rounded"
                                                            />
                                                            <span className="text-xs font-bold text-gray-300 group-hover:text-blue-400 transition-colors">Validar 51%</span>
                                                        </label>
                                                        <label className="flex items-center gap-2 cursor-pointer group">
                                                            <input
                                                                type="checkbox"
                                                                checked={p.exibir_2_3 || false}
                                                                onChange={(e) => salvarConfigQuorum(p.id, 'exibir_2_3', e.target.checked)}
                                                                className="w-5 h-5 accent-blue-600 rounded"
                                                            />
                                                            <span className="text-xs font-bold text-gray-300 group-hover:text-blue-400 transition-colors">Validar 2/3</span>
                                                        </label>
                                                    </div>
                                                )}
                                                {/* 👆👆👆 FIM DOS CHECKBOXES DE QUÓRUM 👆👆👆 */}

                                            </div>
                                        )}

                                        {/* RENDERIZAÇÃO DOS GRÁFICOS LIBERADOS */}
                                        <div className="flex-1 flex flex-col items-center justify-end w-full">

                                            {/* GRÁFICO PIZZA */}
                                            {showPizza && (
                                                <div className="flex flex-col items-center w-full">
                                                    <div className="relative w-48 h-48 md:w-64 md:h-64 mx-auto flex items-center justify-center mb-6">
                                                        {/* 🛠️ ALTERAÇÃO AQUI: Adicionado overflow-visible */}
                                                        <svg className="w-full h-full transform -rotate-90 overflow-visible" viewBox="0 0 36 36">
                                                            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="rgba(255,255,255,0.05)" strokeWidth="3" />
                                                            {totalPesos > 0 && p.opcoes.map((op, i) => {
                                                                const percent = (Number(op.votos) / totalPesos) * 100;

                                                                // 🛠️ ALTERAÇÃO AQUI: Se a porcentagem for zero, não desenha nada!
                                                                if (percent === 0) return null;

                                                                let offset = 0;
                                                                for (let j = 0; j < i; j++) offset += (Number(p.opcoes[j].votos) / totalPesos) * 100;
                                                                const angle = ((offset + percent / 2) / 100) * 360;
                                                                const radius = 14.5;
                                                                const x = 18 + radius * Math.cos((angle * Math.PI) / 180);
                                                                const y = 18 + radius * Math.sin((angle * Math.PI) / 180);
                                                                return (
                                                                    <g key={i}>
                                                                        <circle cx="18" cy="18" r="15.915" fill="transparent" stroke={op.cor || cores[i % cores.length]} strokeWidth="3" strokeDasharray={`${percent} ${100 - percent}`} strokeDashoffset={100 - offset} strokeLinecap="round" className="transition-all duration-1000" />
                                                                        {percent > 5 && <text x={x} y={y} fill="white" fontSize="4" fontWeight="900" textAnchor="middle" transform={`rotate(90, ${x}, ${y})`} className="drop-shadow-lg">{percent.toFixed(0)}%</text>}
                                                                    </g>
                                                                );
                                                            })}
                                                        </svg>
                                                        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none pointer-events-none">
                                                            <span className={`font-black text-white ${(votacaoSelecionada?.casas_decimais || 4) > 4
                                                                ? 'text-2xl md:text-4xl' // Fonte menor para 6 casas
                                                                : 'text-4xl md:text-6xl' // Fonte padrão para 2 ou 4 casas
                                                                }`}>
                                                                {votacaoSelecionada.modo_calculo === 'fracao'
                                                                    ? totalPesos.toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',')
                                                                    : totalVotantes
                                                                }
                                                            </span>
                                                            <span className="text-[10px] uppercase text-gray-500 font-bold tracking-widest mt-1">
                                                                {votacaoSelecionada.modo_calculo === 'fracao' ? 'Fração Total' : 'Total Votos'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* BARRAS VERTICAIS */}
                                            {showVertical && (
                                                <div className="w-full flex flex-col items-center mt-4">

                                                    {/* NOVO: TOTALIZADOR VERTICAL */}
                                                    <div className="mb-8 flex flex-col items-center bg-black/20 px-8 py-4 rounded-3xl border border-white/5 shadow-inner">
                                                        <span className="text-4xl font-black text-white leading-none mb-2 drop-shadow-lg">
                                                            {/* 🛠️ AJUSTE: Totalizador do gráfico vertical com casas dinâmicas */}
                                                            {votacaoSelecionada.modo_calculo === 'fracao' ? totalPesos.toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',') : totalVotantes}
                                                        </span>
                                                        <span className="text-[10px] uppercase text-gray-500 font-bold tracking-widest">
                                                            {votacaoSelecionada.modo_calculo === 'fracao' ? 'Fração Total' : 'Total de Votos'}
                                                        </span>
                                                    </div>

                                                    <div className="w-full flex flex-nowrap justify-center gap-4 md:gap-6 px-2 overflow-x-auto no-scrollbar items-end relative h-48">
                                                        {p.opcoes.map((op, i) => {
                                                            const percent = totalPesos > 0 ? (Number(op.votos) / totalPesos) * 100 : 0;
                                                            return (
                                                                <div key={i} className="flex flex-col items-center justify-end group relative min-w-[60px] flex-1 h-full">
                                                                    <span className="text-4xl font-black text-white mb-2 tracking-tighter whitespace-nowrap">{votacaoSelecionada.modo_calculo === 'fracao' ? Number(op.votos).toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',') : Math.floor(op.votos)}</span>
                                                                    <div className="w-full flex flex-col items-center justify-end h-full">
                                                                        <div className="w-12 md:w-16 rounded-t-xl transition-all duration-1000 ease-out shadow-[0_0_30px_rgba(0,0,0,0.3)] flex items-center justify-center relative overflow-hidden" style={{ height: `${percent > 0 ? percent : 5}%`, backgroundColor: op.cor || cores[i % cores.length], minHeight: '20px' }}>
                                                                            {percent > 15 && <span className="text-base font-black text-white drop-shadow-md">{percent.toFixed(0)}%</span>}
                                                                        </div>
                                                                    </div>
                                                                    <div className="mt-3 w-full px-1"><span className="text-[10px] text-gray-400 font-black uppercase tracking-widest text-center block truncate">{op.texto}</span></div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                            {/* BARRAS HORIZONTAIS */}
                                            {showHorizontal && (
                                                <div className="w-full flex flex-col items-center mt-4">

                                                    {/* NOVO: TOTALIZADOR HORIZONTAL */}
                                                    <div className="mb-8 flex flex-col items-center bg-black/20 px-8 py-4 rounded-3xl border border-white/5 shadow-inner">
                                                        <span className="text-4xl font-black text-white leading-none mb-2 drop-shadow-lg">
                                                            {/* 🛠️ AJUSTE: Totalizador do gráfico horizontal com casas dinâmicas */}
                                                            {votacaoSelecionada.modo_calculo === 'fracao' ? totalPesos.toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',') : totalVotantes}
                                                        </span>
                                                        <span className="text-[10px] uppercase text-gray-500 font-bold tracking-widest">
                                                            {votacaoSelecionada.modo_calculo === 'fracao' ? 'Fração Total' : 'Total de Votos'}
                                                        </span>
                                                    </div>

                                                    <div className="w-full flex flex-col gap-5 px-2">
                                                        {p.opcoes.map((op, i) => {
                                                            const percent = totalPesos > 0 ? (Number(op.votos) / totalPesos) * 100 : 0;
                                                            return (
                                                                <div key={i} className="flex flex-col w-full text-left">
                                                                    <div className="flex justify-between items-end mb-2">
                                                                        <span className="text-xl text-gray-300 font-black uppercase tracking-widest truncate pr-4">{op.texto}</span>
                                                                        <span className="text-2xl font-black text-white shrink-0">{votacaoSelecionada.modo_calculo === 'fracao' ? Number(op.votos).toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',') : Math.floor(op.votos)}
                                                                            <span className="text-gray-500 ml-1 text-[10px]">({percent.toFixed(0)}%)</span>
                                                                        </span>
                                                                    </div>
                                                                    <div className="w-full h-4 bg-black/40 rounded-full overflow-hidden shadow-inner">
                                                                        <div className="h-full rounded-full transition-all duration-1000 shadow-[0_0_15px_rgba(0,0,0,0.2)]" style={{ width: `${percent}%`, backgroundColor: op.cor || cores[i % cores.length], minWidth: percent > 0 ? '4px' : '0' }} />
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* CORREÇÃO 3: LEGENDA INFERIOR PROTEGIDA E MOVIDA PARA BAIXO DOS GRÁFICOS */}

                                        {showPizza && (
                                            <div className="mt-8 flex justify-center flex-wrap gap-2 md:gap-3 text-gray-500 border-t border-white/5 pt-8 w-full">
                                                {p.opcoes.map((op, i) => (
                                                    <div key={i} className="flex items-center gap-2 md:gap-3 bg-black/20 px-3 md:px-5 py-2 md:py-3 rounded-xl md:rounded-2xl border border-white/5 shadow-inner">
                                                        <div className="w-4 h-4 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: op.cor || cores[i % cores.length] }} />
                                                        <span className="text-white text-lg font-black tracking-tight whitespace-nowrap uppercase">
                                                            {op.texto}
                                                            <span className="text-blue-400 ml-2 text-base font-bold">
                                                                ({votacaoSelecionada.modo_calculo === 'fracao' ? Number(op.votos).toFixed(votacaoSelecionada?.casas_decimais || 4).replace('.', ',') : Math.floor(op.votos)})
                                                            </span>
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}


                                        {(p.exibir_51 || p.exibir_2_3) && isAdmin && (
                                            <div className="flex flex-wrap justify-center gap-6 mt-8 border-t border-white/5 pt-8 w-full animate-in fade-in slide-in-from-bottom-2">

                                                {(() => {
                                                    if (!p.opcoes || p.opcoes.length === 0) return null;

                                                    // Pega o valor da opção mais votada
                                                    const votosDoVencedor = Math.max(...p.opcoes.map(op => Number(op.votos || 0)));

                                                    // Pega a base total do condomínio enviada pelo backend
                                                    const baseDeCalculo = votacaoSelecionada.modo_calculo === 'fracao'
                                                        ? Number(votacaoSelecionada.base_fracoes || 0)
                                                        : Number(votacaoSelecionada.base_unidades || 0);

                                                    // Faz as contas
                                                    const porcentagemAtingida = baseDeCalculo > 0 ? ((votosDoVencedor / baseDeCalculo) * 100) : 0;
                                                    const atingiu51 = porcentagemAtingida > 50;
                                                    const atingiu23 = porcentagemAtingida >= 66.66;

                                                    // Formatadores para deixar a tela bonita (com vírgula no lugar de ponto)
                                                    const baseFormatada = votacaoSelecionada.modo_calculo === 'fracao'
                                                        ? baseDeCalculo.toFixed(votacaoSelecionada.casas_decimais || 4).replace('.', ',')
                                                        : baseDeCalculo;
                                                    const vencedorFormatado = votacaoSelecionada.modo_calculo === 'fracao'
                                                        ? votosDoVencedor.toFixed(votacaoSelecionada.casas_decimais || 4).replace('.', ',')
                                                        : Math.floor(votosDoVencedor);

                                                    return (
                                                        <>
                                                            {p.exibir_51 && (
                                                                <div className={`px-6 py-5 rounded-2xl border shadow-xl transition-all flex flex-col items-center gap-3 w-full md:w-auto min-w-[320px] ${atingiu51
                                                                    ? 'bg-green-500/10 border-green-500/30 text-green-400 shadow-green-500/10'
                                                                    : 'bg-orange-500/10 border-orange-500/30 text-orange-500 shadow-orange-500/10'
                                                                    }`}>
                                                                    <div className="flex items-center gap-3 text-sm md:text-base font-black uppercase tracking-widest">
                                                                        {atingiu51 ? <CheckCircle size={22} /> : <AlertTriangle size={22} />}
                                                                        {atingiu51 ? 'Maioria Absoluta Atingida' : 'Maioria Absoluta Não Atingida'}
                                                                    </div>
                                                                    <div className="bg-black/20 w-full py-2 px-4 rounded-xl text-center border border-white/5">
                                                                        <span className="text-xs font-bold opacity-90 tracking-widest uppercase">
                                                                            Cálculo: {vencedorFormatado} DE {baseFormatada} = {porcentagemAtingida.toFixed(1)}% (META: &gt; 50%)
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {p.exibir_2_3 && (
                                                                <div className={`px-6 py-5 rounded-2xl border shadow-xl transition-all flex flex-col items-center gap-3 w-full md:w-auto min-w-[320px] ${atingiu23
                                                                    ? 'bg-blue-500/10 border-blue-500/30 text-blue-400 shadow-blue-500/10'
                                                                    : 'bg-orange-500/10 border-orange-500/30 text-orange-500 shadow-orange-500/10'
                                                                    }`}>
                                                                    <div className="flex items-center gap-3 text-sm md:text-base font-black uppercase tracking-widest">
                                                                        {atingiu23 ? <CheckCircle size={22} /> : <AlertTriangle size={22} />}
                                                                        {atingiu23 ? 'Quórum 2/3 Atingido' : 'Quórum 2/3 Não Alcançado'}
                                                                    </div>
                                                                    <div className="bg-black/20 w-full py-2 px-4 rounded-xl text-center border border-white/5">
                                                                        <span className="text-xs font-bold opacity-90 tracking-widest uppercase">
                                                                            Cálculo: {vencedorFormatado} DE {baseFormatada} = {porcentagemAtingida.toFixed(1)}% (META: &gt;= 66.6%)
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        )}


                                        {/* INÍCIO DA CORREÇÃO */}
                                        {(() => {
                                            // Exibe apenas se for Admin OU se o checkbox 'mapaLiberado' estiver marcado
                                            if (isAdmin || mapaLiberado) {
                                                return (
                                                    <div className="mt-6 pt-4 border-t border-white/5 flex justify-center">
                                                        <button
                                                            onClick={() => {
                                                                setMapaAbertoId(p.id);
                                                                setPerguntaMapaTexto(p.texto);
                                                            }}
                                                            className="flex items-center gap-2 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 px-6 py-3 rounded-xl transition-all font-bold text-xs uppercase tracking-widest shadow-lg"
                                                        >
                                                            <Users size={16} />
                                                            Ver Mapa de Unidades votantes
                                                        </button>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}
                                        {/* FIM DA CORREÇÃO */}

                                    </div>
                                );
                            })}
                        </div>
                        {/* ========================================================= */}
                        {/* MASTER CARD 3: MAPA DE UNIDADES (QUÓRUM)                  */}
                        {/* ========================================================= */}

                    </div>
                )
            }

            {/* --- MODAL DE USUÁRIOS LOGADOS --- */}
            {
                modalLogados && (
                    <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[100] flex items-center justify-center p-6">
                        <div className="bg-[#1C2A5E] w-full max-w-md p-8 rounded-[2.5rem] border border-blue-500/30 shadow-2xl relative animate-in fade-in zoom-in duration-300 max-h-[80vh] flex flex-col text-left">
                            <button onClick={() => setModalLogados(false)} className="absolute top-6 right-6 text-gray-400 hover:text-white transition-colors bg-white/5 p-2 rounded-full hover:bg-red-500/20">
                                <X size={20} />
                            </button>

                            <h3 className="text-blue-400 text-lg font-black uppercase tracking-tighter flex items-center gap-2 mb-2">
                                <Users size={20} /> Moradores Online
                            </h3>
                            <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold mb-6 border-b border-white/5 pb-4">
                                Total de {listaLogados.length} usuário(s) conectado(s)
                            </p>

                            <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                                {carregandoLogados ? (
                                    <p className="text-center text-gray-500 text-xs py-10 font-bold uppercase animate-pulse">Carregando...</p>
                                ) : listaLogados.length > 0 ? (
                                    listaLogados.map((u, i) => (
                                        <div key={i} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex justify-between items-center hover:bg-blue-600/10 transition-colors">
                                            <p className="text-sm font-black text-white">{u.nome}</p>
                                            <div className="bg-[#111936] px-3 py-1.5 rounded-lg border border-white/5">
                                                <p className="text-[10px] font-black text-blue-400">BL {u.bloco || '-'} / UN {u.unidade || '-'}</p>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-center text-gray-500 text-xs py-10 font-bold uppercase">Nenhum morador online no momento.</p>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }
            {/* --------------------------------- */}
            {
                mapaAbertoId && (
                    <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[100] flex items-center justify-center p-6">
                        <div className="bg-[#1C2A5E] w-full max-w-5xl p-10 rounded-[3rem] border border-green-500/30 shadow-2xl relative animate-in fade-in zoom-in duration-300 max-h-[90vh] overflow-y-auto custom-scrollbar">
                            <button
                                onClick={() => setMapaAbertoId(null)}
                                className="absolute top-8 right-8 text-gray-400 hover:text-white transition-colors bg-white/5 p-2 rounded-full hover:bg-red-500/20"
                            >
                                <X size={24} />
                            </button>
                            <div className="mb-8">
                                <span className="text-[10px] text-green-400 uppercase px-3 py-1 bg-green-500/10 rounded-lg border border-green-500/20 font-black">Tempo Real</span>
                            </div>
                            <MapaQuorumComponent perguntaId={mapaAbertoId} token={token} textoPergunta={perguntaMapaTexto} />
                            <div className="mt-10 flex justify-center gap-8 text-[10px] uppercase tracking-[0.2em] text-gray-400 border-t border-white/5 pt-8">
                                <div className="flex items-center gap-2"><div className="w-3 h-3 bg-white/5 border border-white/10 rounded-sm"></div> Pendente</div>
                                <div className="flex items-center gap-2"><div className="w-3 h-3 bg-green-500 rounded-sm"></div> Confirmado</div>
                            </div>
                        </div>
                    </div>
                )
            }
            {modalExclusao.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[200] flex items-center justify-center p-4 animate-fade-in">
                    <div className="glass-premium p-8 md:p-10 rounded-[2.5rem] max-w-md w-full text-center border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.15)] relative overflow-hidden">

                        {/* Efeito de brilho vermelho no fundo */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>

                        <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 relative z-10">
                            <Trash2 size={32} className="text-red-500" />
                        </div>

                        <h3 className="text-2xl font-black text-white mb-3 tracking-tighter relative z-10">Excluir Votação?</h3>
                        <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">
                            Isso apagará a pauta e <strong>todo o histórico de votos</strong> definitivamente. Esta ação não pode ser desfeita.
                        </p>

                        <div className="flex gap-4 relative z-10">
                            <button
                                onClick={() => setModalExclusao({ aberto: false, idVota: null })}
                                className="flex-1 py-4 rounded-2xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={async () => {
                                    // Aqui executamos a exclusão de verdade
                                    try {
                                        const res = await fetch(`http://localhost:3000/auth/votos/${modalExclusao.idVota}`, {
                                            method: 'DELETE',
                                            headers: { 'Authorization': `Bearer ${token}` }
                                        });
                                        if (res.ok) {
                                            carregarDados();
                                            setModalExclusao({ aberto: false, idVota: null }); // Fecha o modal após o sucesso
                                        }
                                    } catch (e) {
                                        console.error(e);
                                    }
                                }}
                                className="flex-1 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-white bg-red-600 hover:bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:-translate-y-1 transition-all"
                            >
                                Sim, Excluir
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- MODAL DE CONFIRMAÇÃO: EXCLUIR PAUTA (PERGUNTA) --- */}
            {modalPauta.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[200] flex items-center justify-center p-4 animate-fade-in">
                    <div className="glass-premium p-8 md:p-10 rounded-[2.5rem] max-w-md w-full text-center border border-orange-500/30 shadow-[0_0_50px_rgba(249,115,22,0.15)] relative overflow-hidden">

                        {/* Brilho Laranja no fundo */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-orange-500/20 rounded-full blur-3xl pointer-events-none"></div>

                        <div className="w-16 h-16 bg-orange-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-orange-500/20 relative z-10">
                            <Trash2 size={32} className="text-orange-500" />
                        </div>

                        <h3 className="text-2xl font-black text-white mb-3 tracking-tighter relative z-10">Excluir Pauta?</h3>
                        <p className="text-gray-400 text-sm mb-10 leading-relaxed font-medium relative z-10">
                            Isso apagará a pergunta e <strong>todos os votos vinculados a ela</strong>.
                        </p>

                        <div className="flex gap-4 relative z-10">
                            <button
                                onClick={() => setModalPauta({ aberto: false, idPauta: null })}
                                className="flex-1 py-4 rounded-2xl font-bold uppercase text-[10px] tracking-widest text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={async () => {
                                    // Ação de deletar a pauta no banco
                                    try {
                                        const res = await fetch(`http://localhost:3000/auth/perguntas/${modalPauta.idPauta}`, {
                                            method: 'DELETE',
                                            headers: { 'Authorization': `Bearer ${token}` }
                                        });
                                        if (res.ok) {
                                            carregarDados();
                                            setModalPauta({ aberto: false, idPauta: null }); // Fecha modal
                                        }
                                    } catch (e) {
                                        console.error(e);
                                    }
                                }}
                                className="flex-1 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-white bg-orange-600 hover:bg-orange-500 shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:-translate-y-1 transition-all"
                            >
                                Sim, Excluir
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
        // Ache o final do componente VisaoGeral e adicione no array final:
    ), [listaVotacoes, selecionadaId, tipoGrafico, filtro, agora, votacaoSelecionada, logoUrlAtual, mapaAbertoId, perguntaMapaTexto, gerarPDFComprovante, setModalEncerrar]); // ✅ ADICIONE AQUI NO FINAL
};

// --- TELA DE RELATÓRIOS (BASE) ---
const TelaRelatorios = ({ votacoes, token }) => {
    const [votacaoSelecionada, setVotacaoSelecionada] = useState('');
    const [gerando, setGerando] = useState(false);

    // Filtra apenas as votações encerradas
    const votacoesEncerradas = votacoes.filter(v => v.status === 'encerrada');

    // Função auxiliar para carregar a logo em Base64
    const getBase64ImageFromURL = (url) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.setAttribute("crossOrigin", "anonymous");
            img.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL("image/png"));
            };
            img.onerror = error => reject(error);
            img.src = url;
        });
    };

    // --- NOVA FUNÇÃO UNIFICADA DE CABEÇALHO (Aqui está a função que estava faltando!) ---
    const desenharCabecalhoPadrao = async (doc, titulo, info) => {
        const larguraPagina = doc.internal.pageSize.getWidth();

        // Fundo Azul Escuro do Cabeçalho
        doc.setFillColor(22, 31, 61);
        doc.rect(0, 0, larguraPagina, 38, 'F');

        // 1. Logo Esquerda (Condomínio) dentro de um quadrado branco
        if (info && info.logo_url) {
            try {
                const imgData = await getBase64ImageFromURL(info.logo_url);
                doc.setFillColor(255, 255, 255);
                doc.rect(10, 4, 30, 30, 'F'); // Quadrado branco
                doc.addImage(imgData, "PNG", 12, 6, 26, 26); // Imagem centralizada
            } catch (e) { console.warn("Logo esquerdo não carregado"); }
        }

        // 2. Logo Direita (Speed Vote) dentro de um quadrado branco
        try {
            // Busca a imagem speedvote.jpg que deve estar salva na pasta public/
            const imgSpeed = await getBase64ImageFromURL(window.location.origin + '/speedvote.jpg');
            doc.setFillColor(255, 255, 255);
            doc.rect(larguraPagina - 40, 4, 30, 30, 'F');
            doc.addImage(imgSpeed, "JPEG", larguraPagina - 38, 6, 26, 26);
        } catch (e) {
            console.warn("Logo Speed Vote não carregado. Certifique-se de ter a imagem 'speedvote.jpg' na pasta public.");
        }

        // 3. Textos Centrais
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.text(titulo, larguraPagina / 2, 20, { align: "center" });

        if (info) {
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            const nomeEmpresa = info.empresa_nome || '';
            const cnpjEmpresa = info.empresa_cnpj ? ` - CNPJ: ${info.empresa_cnpj}` : '';
            doc.text(`${nomeEmpresa}${cnpjEmpresa}`, larguraPagina / 2, 28, { align: "center" });
        }
    };

    // =================================================================
    // 1. GERAR LISTA DE PRESENÇA
    // =================================================================
    const gerarListaPresenca = async () => {
        setGerando(true);
        try {
            const res = await fetch(`http://localhost:3000/auth/relatorios/${votacaoSelecionada}/presenca`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error("Erro ao buscar dados.");

            const data = await res.json();
            const { info, presencas } = data;

            const doc = new jsPDF('landscape');

            // Aplica o cabeçalho padronizado
            await desenharCabecalhoPadrao(doc, "LISTA DE PRESENÇA - ASSEMBLEIA VIRTUAL", info);

            // --- INFORMAÇÕES DO EVENTO (Ajustadas para baixo do cabeçalho) ---
            doc.setTextColor(40, 40, 40);
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(`Pauta / Evento: ${info.titulo}`, 15, 48);

            const dInicio = new Date(info.data_inicio).toLocaleString('pt-BR');
            const dFim = new Date(info.data_fim).toLocaleString('pt-BR');
            doc.setFont("helvetica", "normal");
            doc.text(`Período de Apuração: ${dInicio} até ${dFim}`, 15, 54);

            doc.setFont("helvetica", "bold");
            doc.text(`Total de Votantes Presentes: ${presencas.length}`, 282, 48, { align: "right" });

            // --- TABELA REORGANIZADA ---
            const tableColumn = [
                "Ordem",
                "Nome do Votante",
                "Bloco",
                "Unidade",
                "Data/Hora Login",
                "Data/Hora Logout",
                "IP Registrado"
            ];

            const tableRows = presencas.map((p, index) => [
                String(index + 1).padStart(3, '0'),
                p.nome || 'Não identificado',
                p.bloco || '-',
                p.unidade || '-',
                p.data_hora_entrada ? new Date(p.data_hora_entrada).toLocaleString('pt-BR') : '---',
                p.data_logout ? new Date(p.data_logout).toLocaleString('pt-BR') : '---',
                p.ip || '---'
            ]);

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 62, // Abaixou para não conflitar com o cabeçalho maior
                theme: 'grid',
                tableWidth: 'auto',
                headStyles: {
                    fillColor: [59, 130, 246],
                    textColor: 255,
                    fontStyle: 'bold',
                    halign: 'center',
                    fontSize: 9
                },
                styles: {
                    fontSize: 8,
                    cellPadding: 5,
                    valign: 'middle',
                    halign: 'center'
                },
                columnStyles: {
                    0: { cellWidth: 22 },
                    1: { cellWidth: 'auto' },
                    2: { cellWidth: 20 },
                    3: { cellWidth: 25 },
                    4: { cellWidth: 45 },
                    5: { cellWidth: 45 },
                    6: { cellWidth: 35 }
                },
                margin: { left: 15, right: 15 }
            });

            doc.save(`Lista_Presenca_${info.titulo.replace(/\s+/g, '_')}.pdf`);

        } catch (error) {
            console.error(error);
            alert("Erro ao gerar a Lista de Presença.");
        } finally {
            setGerando(false);
        }
    };

    // =================================================================
    // 2. GERAR RELATÓRIO CONSOLIDADO
    // =================================================================
    const gerarRelatorioConsolidado = async () => {
        if (!votacaoSelecionada) return;
        setGerando(true);

        try {
            const votacao = votacoesEncerradas.find(v => String(v.id) === String(votacaoSelecionada));
            if (!votacao) throw new Error("Votação não encontrada na lista.");

            const doc = new jsPDF('landscape');
            const larguraPagina = doc.internal.pageSize.getWidth();
            const alturaPagina = doc.internal.pageSize.getHeight();

            // --- SLIDE 1: CAPA E ORDEM DO DIA ---
            doc.setFillColor(255, 255, 255);
            doc.rect(0, 0, larguraPagina, alturaPagina, 'F');

            // Aplica o cabeçalho padronizado na capa
            await desenharCabecalhoPadrao(doc, "RELATÓRIO CONSOLIDADO DE VOTAÇÃO", votacao);

            // Títulos da Capa (Ajustados para descer)
            doc.setTextColor(40, 40, 40);
            doc.setFontSize(24);
            doc.setFont("helvetica", "bold");
            doc.text("RESULTADO GERAL", larguraPagina / 2, 70, { align: "center" });

            doc.setTextColor(59, 130, 246);
            doc.setFontSize(16);
            doc.text(votacao.titulo, larguraPagina / 2, 80, { align: "center" });

            doc.setTextColor(150, 150, 150);
            doc.setFontSize(12);
            doc.setFont("helvetica", "normal");
            doc.text(`Assembleia encerrada em: ${new Date(votacao.data_fim).toLocaleDateString('pt-BR')}`, larguraPagina / 2, 88, { align: "center" });

            doc.setTextColor(40, 40, 40);
            doc.setFontSize(14);
            doc.setFont("helvetica", "bold");
            doc.text("ORDEM DO DIA:", 20, 115);

            doc.setFontSize(12);
            doc.setFont("helvetica", "normal");
            let yOrdemDia = 125;
            votacao.perguntas.forEach((p, index) => {
                const textoQuebrado = doc.splitTextToSize(`${index + 1}. ${p.texto}`, larguraPagina - 40);
                doc.text(textoQuebrado, 20, yOrdemDia);
                yOrdemDia += (textoQuebrado.length * 7);
            });

            // --- SLIDES 2 em diante: RESULTADOS POR PAUTA ---
            for (let index = 0; index < votacao.perguntas.length; index++) {
                const p = votacao.perguntas[index];

                doc.addPage();
                doc.setFillColor(255, 255, 255);
                doc.rect(0, 0, larguraPagina, alturaPagina, 'F');

                // Cabeçalho de Pauta padronizado
                await desenharCabecalhoPadrao(doc, `RESULTADO DA PAUTA ${index + 1}`, votacao);

                doc.setTextColor(40, 40, 40);
                doc.setFontSize(18);
                const tituloPergunta = doc.splitTextToSize(p.texto, larguraPagina - 40);
                doc.text(tituloPergunta, 20, 55);

                let yGrafico = 65 + (tituloPergunta.length * 8);
                const maxLarguraBarra = larguraPagina - 100;
                const totalPesos = p.opcoes.reduce((acc, op) => acc + Number(op.votos || 0), 0);

                // ✅ MUDANÇA AQUI: Trocado p.opcoes.forEach por FOR tradicional para permitir nova página com await
                for (let oIdx = 0; oIdx < p.opcoes.length; oIdx++) {
                    const op = p.opcoes[oIdx];

                    // ✅ LÓGICA DE QUEBRA DE PÁGINA INTELIGENTE
                    // Se o Y atual chegar a 45 pontos do final, ele cria uma folha nova antes de bater no rodapé
                    if (yGrafico > alturaPagina - 45) {
                        doc.addPage();
                        doc.setFillColor(255, 255, 255);
                        doc.rect(0, 0, larguraPagina, alturaPagina, 'F'); // Fundo branco

                        // Redesenha o cabeçalho indicando que é continuação
                        await desenharCabecalhoPadrao(doc, `RESULTADO DA PAUTA ${index + 1} (Continuação)`, votacao);

                        yGrafico = 55; // Reseta a altura para o topo da nova página
                    }

                    const votos = Number(op.votos || 0);
                    const percentual = totalPesos > 0 ? (votos / totalPesos) * 100 : 0;
                    const larguraBarra = totalPesos > 0 ? (percentual / 100) * maxLarguraBarra : 1;

                    doc.setFontSize(12);
                    doc.setFont("helvetica", "bold");
                    doc.setTextColor(60, 60, 60);
                    doc.text(op.texto.toUpperCase(), 20, yGrafico);

                    doc.setFillColor(220, 224, 230);
                    doc.roundedRect(20, yGrafico + 4, maxLarguraBarra, 12, 2, 2, 'F');

                    if (votos > 0) {
                        doc.setFillColor(59, 130, 246);
                        doc.roundedRect(20, yGrafico + 4, larguraBarra, 12, 2, 2, 'F');
                    }

                    doc.setFontSize(14);
                    doc.setTextColor(59, 130, 246);
                    doc.text(`${percentual.toFixed(1).replace('.', ',')}%`, 25 + maxLarguraBarra, yGrafico + 13);

                    doc.setFontSize(10);
                    doc.setTextColor(100, 100, 100);
                    doc.setFont("helvetica", "normal");
                    const formatoPeso = votacao.modo_calculo === 'fracao' ? votos.toFixed(votacao.casas_decimais || 4).replace('.', ',') : Math.floor(votos);
                    doc.text(`Total: ${formatoPeso}`, 25 + maxLarguraBarra + 20, yGrafico + 13);

                    yGrafico += 30; // Desce para a próxima barra
                }

                // Rodapé de Totalização (Sempre desenhado no final da última página daquela pauta)
                doc.setDrawColor(200, 200, 200);
                doc.line(20, alturaPagina - 20, larguraPagina - 20, alturaPagina - 20);
                doc.setFontSize(10);
                doc.setTextColor(100, 100, 100);
                doc.setFont("helvetica", "bold");
                const totalGeralFormatado = votacao.modo_calculo === 'fracao' ? totalPesos.toFixed(4).replace('.', ',') : Math.floor(totalPesos);
                doc.text(`TOTAL GERAL COMPUTADO NESTA PAUTA: ${totalGeralFormatado}`, 20, alturaPagina - 12);
            }

            doc.save(`Relatorio_Consolidado_${votacao.titulo.replace(/\s+/g, '_')}.pdf`);

        } catch (error) {
            console.error(error);
            alert("Erro ao gerar o Relatório Consolidado.");
        } finally {
            setGerando(false);
        }
    };

    // =================================================================
    // 3. GERAR MATRIZ DE VOTOS
    // =================================================================
    const gerarMatrizVotos = async () => {
        if (!votacaoSelecionada) return;
        setGerando(true);

        try {
            const res = await fetch(`http://localhost:3000/auth/relatorios/${votacaoSelecionada}/matriz`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error("Erro ao buscar dados da matriz");

            const { info, usuarios, presentes, perguntas, votos } = await res.json();
            const doc = new jsPDF('landscape');

            // Aplica o cabeçalho padronizado
            await desenharCabecalhoPadrao(doc, "MATRIZ DE AUDITORIA DE VOTOS", info);

            doc.setTextColor(40, 40, 40);
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(`Pauta / Evento: ${info.titulo}`, 15, 48);

            // --- TOTAIS E QUÓRUM ---
            const totalCadastrados = usuarios.length;
            const totalPresentes = usuarios.filter(u => presentes.includes(u.id) || votos.some(v => v.usuario_id === u.id)).length;
            const isFracao = info.modo_calculo === 'fracao';

            const fracaoTotalCondominio = usuarios.reduce((acc, u) => acc + parseFloat(u.fracao || 0), 0);
            const fracaoTotalPresente = usuarios.filter(u => presentes.includes(u.id) || votos.some(v => v.usuario_id === u.id))
                .reduce((acc, u) => acc + parseFloat(u.fracao || 0), 0);

            doc.setFontSize(9);
            doc.text(`Votantes Cadastrados: ${totalCadastrados}`, 200, 45);
            doc.text(`Votantes Presentes: ${totalPresentes}`, 200, 50);
            doc.text(`Representação Total: ${isFracao ? fracaoTotalCondominio.toFixed(4).replace('.', ',') : totalCadastrados}`, 250, 45);
            doc.text(`Representação Presente: ${isFracao ? fracaoTotalPresente.toFixed(4).replace('.', ',') : totalPresentes}`, 250, 50);

            // --- MONTAGEM DA TABELA DINÂMICA ---
            const tableColumn = ["Status", "Unid/Bloco", "Nome do Votante", isFracao ? "Fração" : "Peso"];

            // Adiciona as perguntas como colunas
            perguntas.forEach((p, idx) => tableColumn.push(`Pauta ${idx + 1}`));

            const tableRows = [];

            usuarios.forEach(u => {
                const isPresente = presentes.includes(u.id) || votos.some(v => v.usuario_id === u.id);

                const row = [
                    isPresente ? "PRESENTE" : "AUSENTE",
                    `${u.unidade || '-'} / ${u.bloco || '-'}`,
                    u.nome,
                    isFracao ? parseFloat(u.fracao || 0).toFixed(info.casas_decimais || 4).replace('.', ',') : (u.peso || 1)
                ];

                // Preenche as respostas de cada pergunta
                perguntas.forEach(p => {
                    const votosDoUsuario = votos.filter(v => v.usuario_id === u.id && v.pergunta_id === p.id);

                    if (votosDoUsuario.length === 0) {
                        row.push("NÃO VOTOU");
                    } else {
                        if (info.sigilosa) {
                            row.push("[VOTO SECRETO]");
                        } else {
                            const escolhas = votosDoUsuario.map(v => v.texto_opcao).join(" + ");
                            row.push(escolhas);
                        }
                    }
                });

                tableRows.push(row);
            });

            // Geração da Tabela
            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 60, // Ajustado para baixo do cabeçalho novo
                theme: 'grid',
                headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold', halign: 'center' },
                styles: { fontSize: 7, cellPadding: 2, valign: 'middle' },
                columnStyles: {
                    0: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
                    1: { cellWidth: 20, halign: 'center' },
                    2: { cellWidth: 40 },
                    3: { cellWidth: 15, halign: 'center' }
                },
                didParseCell: function (data) {
                    if (data.section === 'body') {
                        if (data.column.index === 0) {
                            data.cell.styles.textColor = data.cell.raw === 'PRESENTE' ? [34, 197, 94] : [239, 68, 68];
                        }
                        if (data.cell.raw === 'NÃO VOTOU') {
                            data.cell.styles.textColor = [150, 150, 150];
                            data.cell.styles.fontStyle = 'italic';
                        }
                    }
                }
            });

            doc.save(`Matriz_Votos_${info.titulo.replace(/\s+/g, '_')}.pdf`);

        } catch (error) {
            console.error(error);
            alert("Erro ao gerar Matriz de Votos.");
        } finally {
            setGerando(false);
        }
    };


    // =================================================================
    // 5. NOVO: GERAR RELATÓRIO DE CHAT (INTERAÇÕES)
    // =================================================================
    const gerarRelatorioChat = async () => {
        if (!votacaoSelecionada) return;
        setGerando(true);

        try {
            // Busca as mensagens no banco de dados
            const resChat = await fetch(`http://localhost:3000/auth/chat/${votacaoSelecionada}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!resChat.ok) throw new Error("Erro ao buscar mensagens do chat");
            const mensagens = await resChat.json();

            // Busca os dados da votação para o cabeçalho
            const votacao = votacoesEncerradas.find(v => String(v.id) === String(votacaoSelecionada));

            const doc = new jsPDF('portrait');

            // Aplica o cabeçalho padrão com logos
            await desenharCabecalhoPadrao(doc, "REGISTRO DE INTERAÇÕES (CHAT)", votacao);

            // Informações do Evento
            doc.setTextColor(40, 40, 40);
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(`Assembleia: ${votacao.titulo}`, 15, 52);
            doc.setFont("helvetica", "normal");
            doc.text(`Total de Mensagens Registradas: ${mensagens.length}`, 15, 58);

            const tableColumn = ["Data/Hora", "Participante", "Mensagem"];
            const tableRows = mensagens.map(m => [
                new Date(m.created_at).toLocaleString('pt-BR'),
                `${m.usuario_nome} (${m.usuario_tipo === 'votante' ? 'Morador' : 'Admin'})`,
                m.texto
            ]);

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 65,
                theme: 'grid',
                headStyles: { fillColor: [22, 31, 61], textColor: 255, fontStyle: 'bold', halign: 'center' },
                styles: { fontSize: 9, cellPadding: 4, valign: 'middle' },
                columnStyles: {
                    0: { cellWidth: 35, halign: 'center' },
                    1: { cellWidth: 50 },
                    2: { cellWidth: 'auto' }
                }
            });

            doc.save(`Relatorio_Chat_${votacao.titulo.replace(/\s+/g, '_')}.pdf`);

        } catch (error) {
            console.error(error);
            alert("Erro ao gerar o relatório do chat.");
        } finally {
            setGerando(false);
        }
    };

    return (
        <div className="animate-fade-in flex flex-col items-center font-sans font-bold relative text-white">
            <div className="w-full max-w-7xl px-4 md:px-0">
                <h2 className="text-4xl font-bold text-white mb-2 text-left tracking-tighter">Central de Relatórios</h2>
                <p className="text-gray-400 text-[10px] uppercase tracking-[0.3em] font-black text-left mb-8">
                    Documentação Oficial e Auditoria
                </p>

                <div className="bg-white/5 border border-white/10 rounded-[2.5rem] p-8 shadow-2xl">
                    <div className="mb-8">
                        <label className="text-[10px] text-gray-500 uppercase font-black ml-2 mb-2 block tracking-widest">
                            1. Selecione a Assembleia
                        </label>
                        <select
                            value={votacaoSelecionada}
                            onChange={(e) => setVotacaoSelecionada(e.target.value)}
                            className="w-full bg-[#111936]/50 border border-white/10 rounded-xl p-4 text-white font-bold outline-none focus:border-blue-500 transition-all cursor-pointer"
                        >
                            <option value="" className="bg-[#111936]">-- Escolha uma votação encerrada --</option>
                            {votacoesEncerradas.map(v => (
                                <option key={v.id} value={v.id} className="bg-[#111936]">
                                    {v.titulo} (Finalizada em {new Date(v.data_fim).toLocaleDateString()})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* NOVO LAYOUT COM 2 COLUNAS */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-white/5 pt-8">

                        {/* COLUNA 1: PRESENÇA */}
                        <div className="bg-blue-600/10 border border-blue-500/20 p-5 md:p-6 rounded-2xl flex flex-col h-fit shadow-inner">
                            <h3 className="text-blue-400 uppercase text-xs tracking-widest mb-2 flex items-center gap-2">
                                <Users size={16} /> Presença e Acessos
                            </h3>
                            <p className="text-gray-400 text-[10px] mb-6">
                                Relatório contendo a lista de moradores presentes, frações representadas e log de conexões.
                            </p>

                            <button
                                disabled={!votacaoSelecionada || gerando}
                                onClick={gerarListaPresenca}
                                className={`w-full py-3 rounded-xl uppercase text-[10px] font-black tracking-widest transition-all ${votacaoSelecionada ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg' : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'}`}
                            >
                                {gerando ? 'Gerando...' : 'Gerar Lista de Presença'}
                            </button>
                        </div>
                        {/* COLUNA 2: RESULTADOS GERAIS */}
                        <div className="bg-blue-600/10 border border-blue-500/20 p-5 md:p-6 rounded-2xl flex flex-col h-full shadow-inner">
                            <h3 className="text-blue-400 uppercase text-xs tracking-widest mb-2 flex items-center gap-2">
                                <BarChart3 size={16} /> Resultados Gerais
                            </h3>
                            <p className="text-gray-400 text-[10px] mb-6 flex-1">Gráficos consolidados e matriz completa de votos (auditoria detalhada de quem votou em quê).</p>

                            <div className="flex flex-col gap-2 mt-auto">
                                <button
                                    disabled={!votacaoSelecionada || gerando}
                                    onClick={gerarRelatorioConsolidado}
                                    className={`w-full py-3 rounded-xl uppercase text-[10px] font-black tracking-widest transition-all ${votacaoSelecionada ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg' : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'}`}
                                >
                                    {gerando ? 'Gerando...' : 'Relatório Consolidado'}
                                </button>
                                <button
                                    disabled={!votacaoSelecionada || gerando}
                                    onClick={gerarMatrizVotos}
                                    className={`w-full py-3 rounded-xl uppercase text-[10px] font-black tracking-widest transition-all ${votacaoSelecionada ? 'bg-white/10 hover:bg-white/20 text-white border border-white/10' : 'bg-transparent text-gray-600 cursor-not-allowed border border-white/5'}`}
                                >
                                    {gerando ? 'Gerando...' : 'Gerar Matriz de Votos'}
                                </button>
                                <div className="bg-blue-600/10 border border-blue-500/20 p-6 rounded-2xl flex flex-col">
                                    <h3 className="text-blue-400 uppercase text-xs tracking-widest mb-2 flex items-center gap-2">
                                        <MessageSquare size={16} /> Interações e Chat
                                    </h3>
                                    <p className="text-gray-400 text-[10px] mb-6 flex-1">
                                        Exporta o histórico completo de conversas realizadas durante a assembleia para fins de ata e auditoria.
                                    </p>

                                    <button
                                        disabled={!votacaoSelecionada || gerando}
                                        onClick={gerarRelatorioChat}
                                        className={`w-full py-3 rounded-xl uppercase text-[10px] font-black tracking-widest transition-all ${votacaoSelecionada ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg' : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'}`}
                                    >
                                        {gerando ? 'Gerando...' : 'Exportar Chat (PDF)'}
                                    </button>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>
    );
};
// --- LAYOUT ADMINISTRATIVO ---
const AdminLayout = ({ onLogout, votacoes, setVotacoes, carregarDados }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const [selecionadaId, setSelecionadaId] = useState(null);
    const [tipoGrafico, setTipoGrafico] = useState('rosca');
    const [filtro, setFiltro] = useState(location.state || {});
    const [selecoesGlobais, setSelecoesGlobais] = useState({});
    const [agora, setAgora] = useState(new Date());
    const [modalEncerrar, setModalEncerrar] = useState({ aberto: false, idVota: null });

    // ✅ PASSO 1: ADICIONE ESTAS LINHAS
    const [toast, setToast] = useState({ visivel: false, mensagem: '', tipo: 'sucesso' });
    const mostrarToast = (mensagem, tipo = 'sucesso') => {
        setToast({ visivel: true, mensagem, tipo });
        setTimeout(() => setToast(prev => ({ ...prev, visivel: false })), 3000);
    };

    const getBase64ImageFromURL = (url) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.setAttribute("crossOrigin", "anonymous");
            img.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0);
                const dataURL = canvas.toDataURL("image/png");
                resolve(dataURL);
            };
            img.onerror = (error) => reject(error);
            img.src = url;
        });
    };

    const gerarPDFComprovante = async (votacaoId, tituloVotacao) => {
        const token = localStorage.getItem('token');

        try {
            const response = await fetch(`http://localhost:3000/auth/comprovante/${votacaoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error("Erro ao buscar dados");
            const dados = await response.json();
            const info = dados[0];

            const doc = new jsPDF();
            const larguraPagina = doc.internal.pageSize.getWidth();
            const dataEmissao = new Date().toLocaleString('pt-BR');
            const hashValidacao = info.codigo_autenticidade;

            // =========================================================
            // 🛠️ INÍCIO DA ALTERAÇÃO: NOVO CABEÇALHO AZUL COM 2 LOGOS
            // =========================================================

            // 1. Fundo Azul Marinho do Cabeçalho
            doc.setFillColor(22, 31, 61);
            doc.rect(0, 0, larguraPagina, 40, 'F');

            // 2. Logo Esquerda (Empresa Contratante)
            if (info.empresa_logo) {
                try {
                    const imgData = await getBase64ImageFromURL(info.empresa_logo);
                    doc.setFillColor(255, 255, 255);
                    doc.rect(10, 5, 30, 30, 'F'); // Quadrado branco de fundo
                    doc.addImage(imgData, "PNG", 12, 7, 26, 26);
                } catch (e) { console.warn("Logo da empresa não carregado"); }
            }

            // 3. Logo Direita (SpeedVote)
            try {
                const imgSpeed = await getBase64ImageFromURL(window.location.origin + '/speedvote.jpg');
                doc.setFillColor(255, 255, 255);
                doc.rect(larguraPagina - 40, 5, 30, 30, 'F'); // Quadrado branco de fundo
                doc.addImage(imgSpeed, "JPEG", larguraPagina - 38, 7, 26, 26);
            } catch (e) { console.warn("Logo SpeedVote não carregado"); }

            // 4. Textos do Cabeçalho (Centralizados)
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(14);
            doc.setFont("helvetica", "bold");
            doc.text("COMPROVANTE DE VOTAÇÃO DIGITAL", larguraPagina / 2, 18, { align: "center" });

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(info.empresa_nome, larguraPagina / 2, 25, { align: "center" });
            doc.text("Sistema SpeedVote Online", larguraPagina / 2, 31, { align: "center" });

            // =========================================================
            // 🛠️ FIM DA ALTERAÇÃO DO CABEÇALHO
            // =========================================================

            // --- DADOS DO VOTANTE (Ajuste de posição para não sobrepor o cabeçalho) ---
            doc.setTextColor(40, 40, 40);
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text("DADOS DO VOTANTE", 14, 55);
            doc.line(14, 57, 60, 57);

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(`Nome: ${info.usuario_nome}`, 14, 65);
            doc.text(`Unidade: ${info.unidade} - Bloco: ${info.bloco}`, 14, 71);
            doc.text(`Assembleia: ${info.votacao_titulo}`, 14, 77);

            const dataVotacao = info.data_inicio ? new Date(info.data_inicio).toLocaleDateString('pt-BR') : new Date().toLocaleDateString('pt-BR');
            doc.text(`Data da Votação: ${dataVotacao}`, 14, 83);

            const tableColumn = ["Pergunta / Pauta", "Sua Escolha"];
            const tableRows = dados.map(item => [item.pergunta, item.opcao_escolhida]);

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 95,
                theme: 'grid',
                headStyles: { fillColor: [22, 31, 61], textColor: 255, fontStyle: 'bold' },
                styles: { fontSize: 9, cellPadding: 5 },
                columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 60, fontStyle: 'bold' } }
            });

            const finalY = doc.lastAutoTable.finalY + 20;
            doc.setFontSize(8);
            doc.setTextColor(150, 150, 150);
            doc.text(`Este documento comprova a participação do usuário na votação mencionada.`, 14, finalY);
            doc.text(`Emitido em: ${dataEmissao}`, 14, finalY + 5);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(22, 31, 61);
            doc.text(`CÓDIGO DE AUTENTICIDADE: ${hashValidacao}`, 14, finalY + 12);

            doc.save(`Comprovante_Voto_${info.unidade}_${info.bloco}.pdf`);

        } catch (error) {
            console.error(error);
            alert("Não foi possível gerar o comprovante.");
        }
    };
    useEffect(() => {
        const timer = setInterval(() => {
            setAgora(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const token = localStorage.getItem('token');

    useEffect(() => {
        if (location.state) {
            setFiltro(location.state);
            setSelecionadaId(null);
        }
    }, [location.state]);

    const listaVotacoes = Array.isArray(votacoes) ? votacoes.filter(v => {
        if (!v || !v.id) return false;
        const empresaAlvoId = filtro.filtroEmpresa || user.empresa_id;

        if (user.tipo === 'super_admin' && !filtro.filtroEmpresa) {
        } else {
            if (String(v.empresa_id) !== String(empresaAlvoId)) return false;
        }

        if (filtro.filtroStatus) {
            return v.status === filtro.filtroStatus;
        }
        return v.status === 'ativa' || v.status === 'pendente';
    }) : [];

    const votacaoSelecionada = listaVotacoes.find(v => v.id === selecionadaId) || (listaVotacoes.length > 0 ? listaVotacoes[0] : null);
    const cores = ["#22C55E", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4"];

    const limparFiltros = () => {
        setFiltro({});
        navigate('/dashboard', { state: {} });
    };

    // ✅ PASSO 2: SUBSTITUA A FUNÇÃO ATUAL POR ESTA
    const handleEncerrarVotacao = async (id) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/votos/${id}/encerrar`, {
                method: 'PUT', headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                mostrarToast("Votação encerrada com sucesso!", 'sucesso');
                carregarDados();
                return true; // Confirma que deu certo
            } else {
                mostrarToast("Erro ao encerrar votação.", 'erro');
                return false;
            }
        } catch (error) {
            mostrarToast("Erro de conexão.", 'erro');
            return false;
        }
    };

    const alterarStatusPergunta = async (perguntaId, novoStatus) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/perguntas/${perguntaId}/status`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ status: novoStatus })
            });
            if (res.ok) { carregarDados(); }
        } catch (e) { console.error(e); }
    };

    const salvarConfigQuorum = async (perguntaId, campo, valor) => {
        try {
            const res = await fetch(`http://localhost:3000/auth/perguntas/${perguntaId}/config-quorum`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ [campo]: valor })
            });
            if (res.ok) carregarDados(); // Recarrega a tela para mostrar o selo na hora
        } catch (e) {
            console.error("Erro ao salvar configuração de quórum", e);
        }
    };

    const toggleGrafico = async (perguntaId, campo, valorAtual, pautaAtual) => {
        try {
            const payload = {
                liberar_pizza: pautaAtual.liberar_pizza,
                liberar_vertical: pautaAtual.liberar_vertical,
                liberar_horizontal: pautaAtual.liberar_horizontal,
                liberar_mapa: pautaAtual.liberar_mapa,
                [campo]: !valorAtual
            };

            const res = await fetch(`http://localhost:3000/auth/perguntas/${perguntaId}/graficos`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) carregarDados();
        } catch (e) {
            console.error("Erro ao alterar permissão:", e);
        }
    };

    return (
        /* ALTERAÇÃO 1: flex-col para mobile, md:flex-row para desktop */
        <div className="flex flex-col md:flex-row h-screen bg-[#111936] overflow-hidden font-sans font-bold text-white relative">

            <aside className="fixed bottom-0 left-0 w-full h-16 md:relative md:w-20 md:h-full bg-[#161F3D] border-t md:border-t-0 md:border-r border-white/5 flex flex-row md:flex-col items-center justify-around md:justify-start py-0 md:py-8 shrink-0 shadow-[0_-10px_30px_rgba(0,0,0,0.3)] md:shadow-2xl font-bold font-sans z-50">

                {/* Logo Oculto no Mobile */}
                <div className="hidden md:flex w-12 h-12 bg-blue-600 rounded-2xl items-center justify-center text-white mb-10 shadow-lg shadow-blue-600/20">
                    <Vote size={28} />
                </div>

                {/* Nav em linha no mobile, coluna no desktop */}
                <nav className="flex flex-row md:flex-col gap-2 md:gap-6 text-white items-center w-full md:w-auto justify-around md:justify-start flex-1 md:flex-none h-full md:h-auto px-2 md:px-0">
                    {/* Ícone Home - Todos Vêem */}
                    <Link to="/dashboard" onClick={() => setFiltro({})} title="Votações" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard' && !filtro.filtroStatus ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                        <LayoutGrid size={24} className="md:w-7 md:h-7" />
                    </Link>

                    {/* NOVO: Ícone CHAT - Agora FORA da trava, todos vêem! */}
                    <Link to="/dashboard/chat" title="Chat" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard/chat' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                        <MessageSquare size={24} className="md:w-7 md:h-7" />
                    </Link>

                    {/* Histórico para Votante */}
                    {user.tipo === 'votante' && (
                        <button onClick={() => navigate('/dashboard', { state: { filtroEmpresa: user.empresa_id, filtroStatus: 'encerrada', nomeEmpresa: 'Histórico' } })} className={`p-2.5 md:p-3 rounded-2xl transition-all ${filtro.filtroStatus === 'encerrada' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                            <BarChart3 size={24} className="md:w-7 md:h-7" />
                        </button>
                    )}

                    {/* Restante das ferramentas só para Admin */}
                    {user.tipo !== 'votante' && (
                        <>
                            <Link to="/dashboard/empresas" title="Empresas" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard/empresas' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                                <Building size={24} className="md:w-7 md:h-7" />
                            </Link>
                            <Link to="/dashboard/novo" title="Novo" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard/novo' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                                <PlusSquare size={24} className="md:w-7 md:h-7" />
                            </Link>
                            <Link to="/dashboard/relatorios" title="Relatórios" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname.includes('/dashboard/relatorios') ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                                <FileText size={24} className="md:w-7 md:h-7" />
                            </Link>
                            <Link to="/dashboard/usuarios" title="Usuários" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard/usuarios' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                                <Users size={24} className="md:w-7 md:h-7" />
                            </Link>
                            <Link to="/dashboard/auditoria" title="Auditoria" className={`p-2.5 md:p-3 rounded-2xl transition-all ${location.pathname === '/dashboard/auditoria' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>
                                <Lock size={24} className="md:w-7 md:h-7" />
                            </Link>
                        </>
                    )}
                </nav>

                <button onClick={onLogout} title="Sair" className="md:mt-auto p-2.5 md:p-3 text-red-500 hover:bg-red-500/10 rounded-xl transition-all font-bold flex shrink-0 mr-2 md:mr-0">
                    <LogOut size={24} className="md:w-7 md:h-7" />
                </button>
            </aside>

            {/* ALTERAÇÃO 3: Menos padding no mobile (p-4), mas com pb-24 para a barra não tampar o final da tela */}
            <main className="flex-1 p-4 pb-24 md:p-16 w-full h-full overflow-y-auto bg-gradient-to-br from-[#111936] to-[#253675]">
                <Routes>
                    <Route path="/" element={
                        <VisaoGeral
                            user={user}
                            filtro={filtro}
                            limparFiltros={limparFiltros}
                            listaVotacoes={listaVotacoes}
                            selecionadaId={selecionadaId}
                            setSelecionadaId={setSelecionadaId}
                            votacaoSelecionada={votacaoSelecionada}
                            alterarStatusPergunta={alterarStatusPergunta}
                            carregarDados={carregarDados}
                            cores={cores}
                            agora={agora}
                            token={token}
                            tipoGrafico={tipoGrafico}
                            setTipoGrafico={setTipoGrafico}
                            selecoesGlobais={selecoesGlobais}
                            setSelecoesGlobais={setSelecoesGlobais}
                            handleEncerrarVotacao={handleEncerrarVotacao}
                            toggleGrafico={toggleGrafico}
                            navigate={navigate}
                            gerarPDFComprovante={gerarPDFComprovante}
                            setModalEncerrar={setModalEncerrar} // ✅ PASSE A PROP AQUI!
                            salvarConfigQuorum={salvarConfigQuorum}
                        />
                    } />
                    <Route path="/empresas" element={<TelaEmpresas />} />
                    <Route path="/novo" element={<TelaCriar carregarDados={carregarDados} />} />
                    <Route path="/usuarios" element={<TelaUsuarios />} />
                    <Route path="/auditoria" element={<TelaAuditoria />} />
                    <Route path="/relatorios" element={<TelaRelatorios votacoes={votacoes} token={token} />} />
                    <Route path="/chat" element={<TelaChat votacoes={votacoes} token={token} user={user} />} />
                </Routes>
            </main>
            {modalEncerrar.aberto && (
                <div className="fixed inset-0 bg-[#050A18]/90 backdrop-blur-md z-[200] flex items-center justify-center p-4">
                    <div className="glass-premium p-10 rounded-[2.5rem] max-w-md w-full text-center border border-yellow-500/30">
                        <div className="w-16 h-16 bg-yellow-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                            <StopCircle size={32} className="text-yellow-500" />
                        </div>
                        <h3 className="text-2xl font-black text-white mb-2 uppercase">Encerrar Urna?</h3>
                        <p className="text-gray-400 text-sm mb-10">Isso impedirá novos votos imediatamente. Os resultados atuais serão congelados.</p>
                        <div className="flex gap-4">
                            <button
                                onClick={() => setModalEncerrar({ aberto: false, idVota: null })}
                                className="flex-1 py-4 rounded-xl font-bold text-gray-400 bg-white/5 hover:text-white transition-all"
                            >
                                Voltar
                            </button>
                            <button
                                onClick={async () => {
                                    // Aguarda o servidor responder. Se der certo, fecha o modal.
                                    const sucesso = await handleEncerrarVotacao(modalEncerrar.idVota);
                                    if (sucesso) {
                                        setModalEncerrar({ aberto: false, idVota: null });
                                    }
                                }}
                                className="flex-1 py-4 rounded-xl font-black bg-yellow-600 text-white shadow-lg shadow-yellow-600/20 hover:bg-yellow-500 transition-all"
                            >
                                Sim, Encerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- TOAST DE NOTIFICAÇÃO (Substitui o alert nativo) --- */}
            {toast.visivel && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[9999] animate-fade-in animate-slide-up">
                    <div className={`glass-premium flex items-center gap-3 px-8 py-4 rounded-2xl border shadow-2xl ${toast.tipo === 'sucesso' ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                        {toast.tipo === 'sucesso' ? <CheckCircle size={20} className="text-green-400" /> : <AlertCircle size={20} className="text-red-400" />}
                        <span className={`text-sm font-black uppercase tracking-widest ${toast.tipo === 'sucesso' ? 'text-green-50' : 'text-red-50'}`}>
                            {toast.mensagem}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};

function App() {
    const [isAuthenticated, setIsAuthenticated] = useState(() => localStorage.getItem('isLoggedIn') === 'true');
    const [votacoes, setVotacoes] = useState([]);
    const navigate = useNavigate();

    const carregarDados = async () => {
        const token = localStorage.getItem('token');
        if (!token) return;
        try {
            const resVotos = await fetch(`http://localhost:3000/auth/votos/lista?t=${Date.now()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (resVotos.ok) {
                const novosDados = await resVotos.json();
                // Removemos o limitador do JSON.stringify. Agora a tela aceita os dados novos sempre.
                setVotacoes(novosDados);
            }
        } catch (e) {
            console.error("Sem conexão");
        }
    };

    // ... (o useEffect do Heartbeat fica intacto) ...

    useEffect(() => {
        if (isAuthenticated) {
            carregarDados();
            const intervalo = setInterval(carregarDados, 5000);

            // 🛠️ NOVO: ATUALIZAÇÃO IMEDIATA POR FOCO
            // Toda vez que você clicar ou voltar para a aba do sistema, ele busca os dados na mesma hora, sem esperar os 5 segundos!
            const atualizarAoFocar = () => carregarDados();
            window.addEventListener('focus', atualizarAoFocar);

            return () => {
                clearInterval(intervalo);
                window.removeEventListener('focus', atualizarAoFocar);
            };
        }
    }, [isAuthenticated]);

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (isAuthenticated && token) {
            const dispararHeartbeat = async () => {
                try {
                    const res = await fetch('http://localhost:3000/auth/usuarios/heartbeat', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        }
                    });
                    if (res.status === 403 || res.status === 401) {
                        handleLogout();
                    }
                } catch (e) { console.error("Erro no heartbeat"); }
            };

            dispararHeartbeat();
            const heartbeat = setInterval(dispararHeartbeat, 15000); // Mantém o usuário "vivo" no banco
            return () => clearInterval(heartbeat);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        if (isAuthenticated) {
            carregarDados();
            const intervalo = setInterval(carregarDados, 5000);
            return () => clearInterval(intervalo);
        }
    }, [isAuthenticated]);

    // --- NOVO: DETECTOR DE FECHAMENTO DE ABA (MODERNO COM VISIBILITY CHANGE) ---
    useEffect(() => {
        if (isAuthenticated) {
            const handleExit = () => {
                const token = localStorage.getItem('token');
                if (token) {
                    navigator.sendBeacon(`http://localhost:3000/auth/usuarios/beacon-logout?token=${token}`);
                }
            };

            // Removido o 'visibilitychange' que deslogava ao trocar de aba
            window.addEventListener('beforeunload', handleExit);
            return () => window.removeEventListener('beforeunload', handleExit);
        }
    }, [isAuthenticated]);

    const handleLoginSuccess = () => { localStorage.setItem('isLoggedIn', 'true'); setIsAuthenticated(true); };

    const handleLogout = async () => {
        const token = localStorage.getItem('token');
        if (token) {
            try { await fetch('http://localhost:3000/auth/usuarios/logout', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } }); }
            catch (e) { console.error("Erro logout"); }
        }
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        setIsAuthenticated(false);
        navigate('/');
    };

    return (
        <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<AuthScreen onLoginSuccess={handleLoginSuccess} />} />
            <Route path="/dashboard/*" element={isAuthenticated ? <AdminLayout onLogout={handleLogout} votacoes={votacoes} setVotacoes={setVotacoes} carregarDados={carregarDados} /> : <Navigate to="/" replace />} />
        </Routes>
    );
}

// Envolva o componente em React.memo
const MapaQuorumComponent = React.memo(({ perguntaId, token, textoPergunta }) => {
    const [unidades, setUnidades] = useState([]);

    useEffect(() => {
        let isMounted = true;
        const fetchMapa = async () => {
            try {
                const res = await fetch(`http://localhost:3000/auth/perguntas/${perguntaId}/mapa-unidades`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (isMounted && Array.isArray(data)) {
                    setUnidades(prev => JSON.stringify(prev) === JSON.stringify(data) ? prev : data);
                }
            } catch (e) { console.error("Erro mapa", e); }
        };
        fetchMapa();
        const interval = setInterval(fetchMapa, 5000);
        return () => { isMounted = false; clearInterval(interval); };
    }, [perguntaId, token]);

    // --- AQUI ESTÁ A SOMATÓRIA QUE VOCÊ PEDIU ---
    // Filtramos o array de unidades e contamos apenas as que tem 'votou: true'
    const totalVotosReal = unidades.filter(u => u.votou === true).length;

    if (unidades.length === 0) return null;

    return (
        <>
            {/* TÍTULO DINÂMICO COM A SOMATÓRIA REAL NO LUGAR DO "1" */}
            <h3 className="text-green-400 text-sm font-bold uppercase tracking-tighter flex items-center gap-2 mb-10">
                <Users size={20} /> Mapa de Unidades <span className="text-gray-500">— {textoPergunta}</span>
            </h3>

            <h3 className="text-green-400 text-sm font-bold uppercase tracking-tighter flex items-center gap-2 mb-10">
                <Users size={20} /> Quantidade de votos =  {totalVotosReal}
            </h3>

            <div className="grid grid-cols-8 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-16 gap-2 overflow-y-auto max-h-96 p-4">
                {unidades.map((u) => (
                    <div
                        key={`${u.bloco}-${u.unidade}`}
                        className={`aspect-square flex items-center justify-center rounded-lg border transition-all duration-700 ${u.votou
                            ? 'bg-green-500 border-green-400 text-white shadow-[0_0_10px_rgba(34,197,94,0.3)]'
                            : 'bg-white/5 border-white/10 text-gray-600'
                            }`}
                    >
                        {/* AUMENTO DA FONTE: De text-[10px] para text-lg (ou text-base se preferir) */}
                        <span className="text-lg font-black tracking-tighter">
                            {u.unidade}
                        </span>
                    </div>
                ))}
            </div>
        </>
    );
});

const TelaChat = ({ votacoes, token, user }) => {
    const [idVotacaoAtiva, setIdVotacaoAtiva] = useState('');
    const [mensagens, setMensagens] = useState([]);
    const [novoTexto, setNovoTexto] = useState('');
    const scrollRef = React.useRef();

    const vDisponiveis = votacoes.filter(v =>
        user.tipo !== 'votante'
            ? (v.status === 'ativa' || v.status === 'encerrada')
            : ((v.status === 'ativa' || v.status === 'encerrada') && String(v.empresa_id) === String(user.empresa_id))
    );

    // Detecta qual votação está selecionada no momento para saber se bloqueia o teclado
    const votacaoAtual = vDisponiveis.find(v => String(v.id) === String(idVotacaoAtiva));
    const estaEncerrada = votacaoAtual?.status === 'encerrada';

    // Filtra votações: Admin vê ativas, Morador vê apenas a da sua empresa
    const votacoesDisponiveis = votacoes.filter(v =>
        user.tipo !== 'votante' ? v.status === 'ativa' : (v.status === 'ativa' && String(v.empresa_id) === String(user.empresa_id))
    );

    const carregarMensagens = async () => {
        if (!idVotacaoAtiva) return;
        const res = await fetch(`http://localhost:3000/auth/chat/${idVotacaoAtiva}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) setMensagens(await res.json());
    };

    useEffect(() => {
        if (votacoesDisponiveis.length > 0 && !idVotacaoAtiva) setIdVotacaoAtiva(votacoesDisponiveis[0].id);
    }, [votacoesDisponiveis]);

    useEffect(() => {
        carregarMensagens();
        const interval = setInterval(carregarMensagens, 3000);
        return () => clearInterval(interval);
    }, [idVotacaoAtiva]);

    useEffect(() => { scrollRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [mensagens]);

    const enviar = async (e) => {
        e.preventDefault();
        if (!novoTexto.trim()) return;
        const res = await fetch('http://localhost:3000/auth/chat/enviar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ votacaoId: idVotacaoAtiva, texto: novoTexto })
        });
        if (res.ok) { setNovoTexto(''); carregarMensagens(); }
    };
    return (
        <div className="flex flex-col h-full max-w-4xl mx-auto bg-white/5 rounded-[2rem] border border-white/10 overflow-hidden shadow-2xl">
            <div className="p-6 bg-white/5 border-b border-white/10 flex justify-between items-center">
                <div className="text-left">
                    <h2 className="text-blue-400 font-black uppercase tracking-tighter">
                        {estaEncerrada ? 'Arquivo de Conversas' : 'Chat em Tempo Real'}
                    </h2>
                    {estaEncerrada && <span className="text-[9px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded font-black uppercase">Votação Encerrada (Apenas Leitura)</span>}
                </div>

                <select value={idVotacaoAtiva} onChange={e => setIdVotacaoAtiva(e.target.value)} className="bg-[#111936] border border-white/10 p-2 rounded-xl text-[10px] font-bold text-white max-w-[200px]">
                    <option value="">Selecione uma Assembleia...</option>
                    {vDisponiveis.map(v => <option key={v.id} value={v.id}>{v.status === 'encerrada' ? '[ARQUIVO] ' : '[ATIVO] '} {v.titulo}</option>)}
                </select>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-black/20 custom-scrollbar">
                {mensagens.map((m, i) => (
                    <div key={i} className={`flex flex-col ${m.usuario_id === user.id ? 'items-end' : 'items-start'}`}>
                        <span className="text-[9px] font-black uppercase text-gray-500 mb-1 px-2">{m.usuario_nome}</span>
                        <div className={`max-w-[80%] p-4 rounded-2xl text-sm ${m.usuario_id === user.id ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white/10 text-gray-200 rounded-tl-none'}`}>
                            {m.texto}
                        </div>
                    </div>
                ))}
                <div ref={scrollRef} />
            </div>

            {/* 🛠️ MUDANÇA: O formulário só aparece se a votação não estiver encerrada */}
            {!estaEncerrada && idVotacaoAtiva ? (
                <form onSubmit={enviar} className="p-4 bg-[#111936] flex gap-2">
                    <input value={novoTexto} onChange={e => setNovoTexto(e.target.value)} placeholder="Mensagem..." className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500" />
                    <button type="submit" className="bg-blue-600 p-3 rounded-xl hover:bg-blue-500 transition-all"><ArrowRight size={20} /></button>
                </form>
            ) : (
                <div className="p-5 bg-white/5 text-center">
                    <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">
                        {estaEncerrada ? 'As mensagens desta assembleia foram congeladas para auditoria.' : 'Selecione uma assembleia ativa para conversar.'}
                    </p>
                </div>
            )}
        </div>
    );
};
export default App;