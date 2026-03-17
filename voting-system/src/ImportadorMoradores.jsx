import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, FileSpreadsheet, X, CheckCircle2, AlertCircle, Mail } from 'lucide-react';

const ImportadorMoradores = ({ empresaId, onImportSuccess }) => {
    const [dados, setDados] = useState([]);
    const [carregando, setCarregando] = useState(false);

    const [opcaoEmail, setOpcaoEmail] = useState('nao_enviar');
    const [dataAgendamento, setDataAgendamento] = useState('');

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();

        reader.onload = (evt) => {
            const bstr = evt.target.result;
            const wb = XLSX.read(bstr, { type: 'binary' });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws);

            const formatados = data.map(item => ({
                nome: item['Nome'] || item['Nome/Nome fantasia'] || '',
                username: String(item['Login'] || ''), // Internamente usamos username
                cpf: String(item['CPF/CNPJ'] || ''),
                senha: String(item['Senha'] || ''),
                email: String(item['Email'] || item['E-mail'] || item['E-MAIL'] || ''),
                bloco: String(item['Bloco'] || ''),
                unidade: String(item['Unidade'] || ''),
                fracao: parseFloat(item['Fração'] || 0),
                peso: parseFloat(item['Peso'] || 1),
                empresa_id: empresaId,
                tipo: 'votante'
            }));

            setDados(formatados);
        };
        reader.readAsBinaryString(file);
    };

    const salvarNoBanco = async () => {
        if (dados.length === 0) return;

        // 🛠️ TRAVA DE SEGURANÇA: Exige a data se escolheu "Agendar"
        if (opcaoEmail === 'agendar' && !dataAgendamento) {
            alert("Por favor, selecione a data e hora para o agendamento dos e-mails.");
            return;
        }

        setCarregando(true);
        try {
            const token = localStorage.getItem('token');
            const res = await fetch('http://localhost:3000/auth/importar-votantes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                // 🛠️ ALTERAÇÃO AQUI: Enviando votantes E a configuração de e-mail
                body: JSON.stringify({
                    votantes: dados,
                    configEmail: {
                        tipo: opcaoEmail,
                        dataAgendada: opcaoEmail === 'agendar' ? dataAgendamento : null
                    }
                })
            });

            if (res.ok) {
                // --- MANTIDO SEU CÓDIGO PERSONALIZADO ---
                const total = dados.length; // Guarda o total antes de limpar
                setDados([]);

                // Passamos o total para a função de sucesso que o PAI (TelaEmpresas) controla
                if (onImportSuccess) onImportSuccess(total);
                // ---------------------------------------
            } else {
                const errorData = await res.json();
                // Em vez de alert, usamos o console para debug ou enviamos um erro pro pai
                console.error(errorData.error || "Erro na importação");
            }
        } catch (error) {
            console.error("Erro de conexão:", error);
        } finally {
            setCarregando(false);
        }
    };
    return (
        <div className="w-full bg-white/5 border border-white/10 rounded-[2.5rem] p-8 mt-6">
            <div className="flex flex-col items-center justify-center border-2 border-dashed border-white/10 rounded-[2rem] py-12 px-6 hover:bg-white/[0.02] transition-all relative">
                <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    onChange={handleFileUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                />
                <div className="bg-blue-600/20 p-4 rounded-2xl text-blue-500 mb-4">
                    <FileSpreadsheet size={40} />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Importar Planilha de Moradores</h3>
                <p className="text-gray-500 text-sm text-center">Arraste o arquivo aqui ou clique para selecionar</p>
                <p className="text-[9px] text-blue-400 mt-4 uppercase tracking-widest font-black">Excel (.xlsx) ou CSV</p>
            </div>

            {dados.length > 0 && (
                <div className="mt-8 animate-fade-in">

                    {/* 🛠️ BLOCO NOVO: OPÇÕES DE DISPARO DE E-MAIL */}
                    <div className="bg-[#111936] p-6 rounded-[2rem] border border-white/5 mb-6 shadow-inner">
                        <h4 className="text-xs font-black text-white uppercase tracking-widest mb-5 flex items-center gap-2">
                            <Mail size={18} className="text-blue-400" /> Disparo de Credenciais por E-mail
                        </h4>
                        <div className="flex flex-col sm:flex-row gap-4 sm:gap-8">
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input type="radio" name="email_opt" value="nao_enviar" checked={opcaoEmail === 'nao_enviar'} onChange={(e) => setOpcaoEmail(e.target.value)} className="w-5 h-5 accent-blue-600 cursor-pointer" />
                                <span className="text-[11px] font-bold text-gray-400 group-hover:text-white uppercase tracking-wider transition-colors">Não Enviar</span>
                            </label>
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input type="radio" name="email_opt" value="imediato" checked={opcaoEmail === 'imediato'} onChange={(e) => setOpcaoEmail(e.target.value)} className="w-5 h-5 accent-blue-600 cursor-pointer" />
                                <span className="text-[11px] font-bold text-gray-400 group-hover:text-white uppercase tracking-wider transition-colors">Enviar Imediatamente</span>
                            </label>
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input type="radio" name="email_opt" value="agendar" checked={opcaoEmail === 'agendar'} onChange={(e) => setOpcaoEmail(e.target.value)} className="w-5 h-5 accent-blue-600 cursor-pointer" />
                                <span className="text-[11px] font-bold text-gray-400 group-hover:text-white uppercase tracking-wider transition-colors">Agendar Disparo</span>
                            </label>
                        </div>

                        {/* EXIBE O CALENDÁRIO SÓ SE ESCOLHER 'AGENDAR' */}
                        {opcaoEmail === 'agendar' && (
                            <div className="mt-5 pt-5 border-t border-white/5 animate-in fade-in slide-in-from-top-2">
                                <label className="text-[10px] uppercase text-blue-400 mb-2 block font-black tracking-widest">Data e Hora do Envio</label>
                                <input
                                    type="datetime-local"
                                    value={dataAgendamento}
                                    onChange={(e) => setDataAgendamento(e.target.value)}
                                    className="w-full sm:w-auto bg-white/5 border border-white/10 rounded-xl p-3 text-white font-bold outline-none focus:border-blue-500 transition-all"
                                />
                            </div>
                        )}
                    </div>

                    <div className="flex justify-between items-end mb-4 px-2">
                        <h4 className="text-sm font-bold text-green-500 uppercase flex items-center gap-2">
                            <CheckCircle2 size={16} /> {dados.length} registros prontos
                        </h4>
                        <button
                            onClick={salvarNoBanco}
                            disabled={carregando}
                            className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-2xl font-black uppercase text-[11px] tracking-widest shadow-lg transition-all hover:-translate-y-1"
                        >
                            {carregando ? "Processando..." : "Confirmar Importação"}
                        </button>
                    </div>

                    <div className="max-h-60 overflow-y-auto overflow-x-auto rounded-xl border border-white/5 bg-black/20 custom-scrollbar pb-2">
                        <table className="w-full min-w-[900px] text-[10px] text-left text-gray-400">
                            <thead className="sticky top-0 bg-[#161F3D] text-gray-300 uppercase font-black z-10 shadow-sm">
                                <tr>
                                    <th className="p-3">Unidade/Bloco</th>
                                    <th className="p-3">Nome</th>
                                    <th className="p-3">E-mail</th>
                                    <th className="p-3">Login</th>
                                    <th className="p-3">CPF</th>
                                    <th className="p-3">Peso</th>
                                    <th className="p-3">Fração</th>
                                </tr>
                            </thead>
                            <tbody>
                                {dados.map((d, i) => (
                                    <tr key={i} className="border-t border-white/5 hover:bg-white/5">
                                        <td className="p-3">{d.unidade} - {d.bloco}</td>
                                        <td className="p-3 text-white font-bold">{d.nome}</td>
                                        <td className="p-3 text-blue-400">{d.email || '-'}</td>
                                        <td className="p-3">{d.username}</td>
                                        <td className="p-3 text-gray-500">{d.cpf || '-'}</td>
                                        <td className="p-3 text-blue-400 font-bold">{d.peso}</td>
                                        <td className="p-3 text-green-400 font-bold">{Number(d.fracao).toFixed(6)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ImportadorMoradores;