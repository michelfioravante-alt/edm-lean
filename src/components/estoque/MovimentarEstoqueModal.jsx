import React, { useState, useEffect } from 'react';
import AppSelect from '../common/AppSelect';
import Modal from '../common/Modal';
import { ArrowDownCircle, ArrowUpCircle, SlidersHorizontal } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import {
    formatarQtdEstoque,
    formatarUnidadeEstoque,
    parseQtdEstoque,
    qtdEstoque,
    stepUnidadeEstoque,
    unidadeEstoque,
    unidadePermiteDecimal,
} from '../../utils/estoque';

const MOTIVOS = {
    entrada: ['Compra / recebimento', 'Devolução da produção', 'Ajuste de inventário'],
    saida: ['Consumo na produção', 'Quebra / perda', 'Ajuste de inventário'],
};

export default function MovimentarEstoqueModal({ isOpen, onClose, item, tipoInicial = 'entrada' }) {
    const { movimentarEstoque, operadores } = useAppStore();
    const role = useAuthStore((s) => s.role);
    const userName = useAuthStore((s) => s.userName);
    const userEmail = useAuthStore((s) => s.user?.email);
    const isAdmin = role === 'admin';

    const [tipo, setTipo] = useState(tipoInicial); // 'entrada' | 'saida' | 'ajuste'
    const [quantidade, setQuantidade] = useState('');
    const [contagemReal, setContagemReal] = useState('');
    const [motivo, setMotivo] = useState('');
    const [motivoOutro, setMotivoOutro] = useState('');
    const [operador, setOperador] = useState('');
    const [observacao, setObservacao] = useState('');
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (isOpen && item) {
            const inicial = tipoInicial === 'ajuste' || tipoInicial === 'saida' ? tipoInicial : 'entrada';
            setTipo(inicial);
            setQuantidade('');
            setContagemReal(String(qtdEstoque(item)));
            setMotivo(inicial === 'ajuste' ? 'Ajuste de inventário' : MOTIVOS[inicial][0]);
            setMotivoOutro('');
            setOperador('');
            setObservacao('');
            setErro('');
        }
    }, [isOpen, tipoInicial, item?.id]);

    if (!item || !isAdmin) return null;

    const trocarTipo = (novoTipo) => {
        setTipo(novoTipo);
        if (novoTipo === 'ajuste') {
            setContagemReal(String(qtdEstoque(item)));
            setMotivo('Ajuste de inventário');
        } else {
            setMotivo(MOTIVOS[novoTipo][0]);
        }
        setErro('');
    };

    const un = unidadeEstoque(item);
    const saldoAtual = qtdEstoque(item);
    const isAjuste = tipo === 'ajuste';

    const qtd = parseQtdEstoque(quantidade, un);
    const saldoContado = parseQtdEstoque(contagemReal, un);
    const diffAjuste = Math.round((saldoContado - saldoAtual) * 1000) / 1000;

    const saldoExcedido = tipo === 'saida' && qtd > saldoAtual;
    const saldoFinal = isAjuste
        ? saldoContado
        : tipo === 'entrada'
            ? Math.round((saldoAtual + qtd) * 1000) / 1000
            : Math.max(0, Math.round((saldoAtual - qtd) * 1000) / 1000);

    const responsavelPadrao = userName || userEmail?.split('@')[0] || 'Gestor';

    const podeConfirmar = isAjuste
        ? contagemReal !== '' && diffAjuste !== 0
        : qtd > 0 && !saldoExcedido;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saldoExcedido) {
            setErro(`Saída (${formatarQtdEstoque(qtd, un)} ${formatarUnidadeEstoque(un, qtd)}) maior que o saldo atual (${formatarQtdEstoque(saldoAtual, un)} ${formatarUnidadeEstoque(un, saldoAtual)}).`);
            return;
        }
        if (isAjuste && diffAjuste === 0) {
            setErro('A contagem informada é igual ao saldo atual.');
            return;
        }
        setErro('');
        setSalvando(true);
        try {
            if (isAjuste) {
                const tipoMov = diffAjuste > 0 ? 'entrada' : 'saida';
                const motivoAjuste = `Ajuste de contagem (${formatarQtdEstoque(saldoAtual, un)} → ${formatarQtdEstoque(saldoContado, un)} ${formatarUnidadeEstoque(un, saldoContado)})`;
                await movimentarEstoque({
                    itemId: item.id,
                    tipo: tipoMov,
                    quantidade: Math.abs(diffAjuste),
                    motivo: motivoAjuste,
                    operadorNome: operador || responsavelPadrao,
                    observacao: observacao.trim() || null,
                });
            } else {
                await movimentarEstoque({
                    itemId: item.id,
                    tipo,
                    quantidade: qtd,
                    motivo: motivo === 'Outro' ? motivoOutro.trim() : motivo,
                    operadorNome: operador || responsavelPadrao,
                    observacao: observacao.trim() || null,
                });
            }
            onClose();
        } catch (err) {
            setErro(err.message);
        }
        setSalvando(false);
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-lg text-[#E7E9ED] text-sm placeholder-[#565B68] focus:outline-none focus:border-kanban-amber transition-colors';
    const labelCls = 'block text-xs font-bold text-[#7B808F] uppercase tracking-wider mb-1';

    const botaoTipo = (valor, rotulo, Icone, cor) => (
        <button
            type="button"
            onClick={() => trocarTipo(valor)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border font-bold text-xs sm:text-sm transition-colors cursor-pointer ${
                tipo === valor ? cor : 'bg-[#111318] border-[#262A33] text-[#565B68] hover:text-[#E7E9ED]'
            }`}
        >
            <Icone className="w-4 h-4 shrink-0" />
            <span className="truncate">{rotulo}</span>
        </button>
    );

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Movimentar — ${item.nome}`} maxWidth="max-w-lg" noScroll>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex gap-2">
                    {botaoTipo('entrada', 'Entrada', ArrowDownCircle, 'bg-kanban-green/10 border-kanban-green/40 text-kanban-green')}
                    {botaoTipo('saida', 'Saída', ArrowUpCircle, 'bg-[rgba(200,85,88,0.1)] border-[#C85558]/40 text-[#C85558]')}
                    {botaoTipo('ajuste', 'Ajustar', SlidersHorizontal, 'bg-kanban-amber/15 border-kanban-amber/50 text-kanban-amber')}
                </div>

                {isAjuste ? (
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Contagem real ({un})</label>
                            <input
                                type="number"
                                min="0"
                                step={stepUnidadeEstoque(un)}
                                value={contagemReal}
                                onChange={(e) => setContagemReal(e.target.value)}
                                required
                                autoFocus
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Diferença registrada</label>
                            <div className="px-3 py-2 bg-[#111318] border border-[#262A33] rounded-lg text-sm">
                                <span className="text-[#565B68]">{formatarQtdEstoque(saldoAtual, un)}</span>
                                <span className="text-[#565B68] mx-1.5">→</span>
                                <span className="text-[#E7E9ED] font-bold">{formatarQtdEstoque(saldoContado, un)} {formatarUnidadeEstoque(un, saldoContado)}</span>
                                {diffAjuste !== 0 && (
                                    <span className={`ml-1.5 font-mono text-xs font-bold ${diffAjuste > 0 ? 'text-kanban-green' : 'text-[#C85558]'}`}>
                                        ({diffAjuste > 0 ? '+' : '−'}{formatarQtdEstoque(Math.abs(diffAjuste), un)})
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Quantidade ({un})</label>
                            <input
                                type="number"
                                min={unidadePermiteDecimal(un) ? '0.001' : '1'}
                                step={stepUnidadeEstoque(un)}
                                value={quantidade}
                                onChange={(e) => setQuantidade(e.target.value)}
                                required
                                autoFocus
                                placeholder={unidadePermiteDecimal(un) ? 'Ex: 0.5' : '0'}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Saldo após</label>
                            <div className={`px-3 py-2 bg-[#111318] border rounded-lg text-sm ${saldoExcedido ? 'border-[#C85558]/60' : 'border-[#262A33]'}`}>
                                <span className="text-[#565B68]">{formatarQtdEstoque(saldoAtual, un)}</span>
                                <span className="text-[#565B68] mx-1.5">→</span>
                                <span className={saldoExcedido ? 'text-[#C85558] font-bold' : 'text-[#E7E9ED] font-bold'}>
                                    {saldoExcedido ? 'Insuficiente' : `${formatarQtdEstoque(saldoFinal, un)} ${formatarUnidadeEstoque(un, saldoFinal)}`}
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                    {!isAjuste ? (
                        <div>
                            <label className={labelCls}>Motivo</label>
                            <AppSelect value={motivo} onChange={(e) => setMotivo(e.target.value)} sheetTitle="Motivo" className={inputCls}>
                                {MOTIVOS[tipo].map((m) => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                                <option value="Outro">Outro</option>
                            </AppSelect>
                        </div>
                    ) : (
                        <div>
                            <label className={labelCls}>Observação (opcional)</label>
                            <input
                                type="text"
                                value={observacao}
                                onChange={(e) => setObservacao(e.target.value)}
                                placeholder="Ex: Conferência física"
                                className={inputCls}
                            />
                        </div>
                    )}
                    <div>
                        <label className={labelCls}>Responsável</label>
                        <AppSelect value={operador} onChange={(e) => setOperador(e.target.value)} sheetTitle="Responsável" className={inputCls}>
                            <option value="">{responsavelPadrao} (você)</option>
                            {operadores.map((o) => (
                                <option key={o.id} value={o.nome}>{o.nome}</option>
                            ))}
                        </AppSelect>
                    </div>
                </div>

                {!isAjuste && motivo === 'Outro' && (
                    <input
                        type="text"
                        value={motivoOutro}
                        onChange={(e) => setMotivoOutro(e.target.value)}
                        required
                        placeholder="Descreva o motivo"
                        className={inputCls}
                    />
                )}

                {erro && (
                    <p className="text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/20 rounded-lg px-3 py-2 font-bold">
                        {erro}
                    </p>
                )}

                <div className="flex justify-end gap-3 pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-bold text-[#7B808F] hover:text-[#E7E9ED] border border-[#333844] hover:border-[#424856] rounded-lg transition-colors cursor-pointer"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={salvando || !podeConfirmar}
                        className="px-5 py-2 text-sm font-semibold bg-kanban-amber hover:bg-[#c46d32] text-[#111318] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {salvando ? 'Registrando...' : (isAjuste ? 'Confirmar ajuste' : 'Registrar movimento')}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
