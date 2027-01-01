import React, { useState, useEffect, useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import AppSelect from '../common/AppSelect';
import Modal from '../common/Modal';
import { useAppStore } from '../../store/useAppStore';
import {
    SETORES_ESTOQUE,
    UNIDADES_ESTOQUE,
    alertaEstoque,
    custoUnitarioEstoque,
    ehFerramentaEstoque,
    encontrarItensSemelhantes,
    filtrarApenasFerramentas,
    filtrarApenasInsumos,
    labelSetorCompleto,
    labelSetorEstoque,
    placeholderEspecificacaoInsumo,
    qtdEstoque,
    stepUnidadeEstoque,
    unidadeEstoque,
} from '../../utils/estoque';

export default function EditEstoqueModal({
    isOpen,
    onClose,
    item,
    isProgrammerLocked = false,
    lockedSector = 'CNC',
    setoresOpcoes = null,
}) {
    const updateEstoqueItem = useAppStore((s) => s.updateEstoqueItem);
    const estoque = useAppStore((s) => s.estoque);
    const historicoConsumiveis = useAppStore((s) => s.historicoConsumiveis);
    const maquinas = useAppStore((s) => s.maquinas);

    const [nome, setNome] = useState('');
    const [setor, setSetor] = useState('TODOS');
    const [unidade, setUnidade] = useState('un');
    const [alertaMinimo, setAlertaMinimo] = useState('0');
    const [especificacao, setEspecificacao] = useState('');
    const [custoUnitario, setCustoUnitario] = useState('');
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);

    const isFerramenta = ehFerramentaEstoque(item);
    const temMovimentacao = useAppStore((s) => (s.movimentacoesEstoque || []).some((m) => m.estoque_item_id === item?.id));

    const listaSetores = useMemo(() => {
        const base = Array.isArray(setoresOpcoes) && setoresOpcoes.length > 0 ? setoresOpcoes : SETORES_ESTOQUE;
        const atual = item?.setor || 'TODOS';
        if (base.some((s) => s.id === atual)) return base;
        return [{ id: atual, label: labelSetorCompleto(atual), curto: labelSetorEstoque(atual) }, ...base];
    }, [setoresOpcoes, item?.setor]);

    const mesmaCategoria = useMemo(
        () => (isFerramenta ? filtrarApenasFerramentas(estoque) : filtrarApenasInsumos(estoque)),
        [estoque, isFerramenta],
    );

    const setorEfetivo = isProgrammerLocked ? lockedSector : setor;

    const { exato: duplicadoExato, parecidos } = useMemo(
        () => encontrarItensSemelhantes(nome, setorEfetivo, mesmaCategoria, item?.id || null),
        [nome, setorEfetivo, mesmaCategoria, item?.id],
    );

    useEffect(() => {
        if (isOpen && item) {
            setNome(item.nome || '');
            setSetor(isProgrammerLocked ? lockedSector : (item.setor || 'TODOS'));
            setUnidade(unidadeEstoque(item));
            setAlertaMinimo(String(alertaEstoque(item)));
            setEspecificacao(item.especificacao || '');
            const custo = custoUnitarioEstoque(item);
            setCustoUnitario(custo != null ? String(custo) : '');
            setErro('');
        }
    }, [isOpen, item, isProgrammerLocked, lockedSector]);

    if (!item) return null;

    const unidadeTravada = qtdEstoque(item) > 0 || temMovimentacao;

    const setoresComCicloAberto = useMemo(() => {
        if (!item || isFerramenta) return [];
        const abertos = (historicoConsumiveis || []).filter((log) => {
            if (log.dataFim) return false;
            const idLog = log.estoqueItemId || log.estoque_item_id;
            return idLog === item.id;
        });
        const setores = new Set();
        abertos.forEach((log) => {
            const maq = (maquinas || []).find((m) => m.id === log.maquinaId);
            if (maq) setores.add(maq.setor || maq.tipo || 'CNC');
        });
        return [...setores];
    }, [item, isFerramenta, historicoConsumiveis, maquinas]);

    const setorIncompativelComCiclo = useMemo(() => {
        if (!setoresComCicloAberto.length) return false;
        if (setorEfetivo === 'TODOS') return false;
        return setoresComCicloAberto.some((s) => s !== setorEfetivo);
    }, [setoresComCicloAberto, setorEfetivo]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (duplicadoExato) {
            setErro(`Já existe "${duplicadoExato.nome}" cadastrado neste setor.`);
            return;
        }
        if (setorIncompativelComCiclo) {
            setErro(`Este insumo está em uso em máquina(s) de ${setoresComCicloAberto.map(labelSetorEstoque).join(', ')}. Mantenha o setor compatível ou use "Todos os setores".`);
            return;
        }
        setErro('');
        setSalvando(true);
        try {
            await updateEstoqueItem(item.id, {
                nome,
                setor: setorEfetivo,
                unidade,
                alerta_minimo: alertaMinimo,
                categoria: isFerramenta ? 'ferramenta' : 'insumo',
                especificacao,
                custo_unitario: custoUnitario,
            });
            onClose();
        } catch (err) {
            setErro(err?.message || 'Não foi possível salvar as alterações.');
        }
        setSalvando(false);
    };

    const inputCls = 'w-full px-3 py-2 border border-[#333844] bg-[#111318] rounded-lg text-[#E7E9ED] text-sm placeholder-[#565B68] focus:outline-none focus:border-kanban-amber transition-colors';
    const labelCls = 'block text-xs font-bold text-[#7B808F] uppercase tracking-wider mb-1';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isFerramenta ? 'Editar Ferramenta' : 'Editar Insumo'}
            maxWidth="max-w-lg"
            noScroll
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className={labelCls}>Nome</label>
                    <input
                        type="text"
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        required
                        autoFocus
                        className={inputCls}
                    />
                    {duplicadoExato && (
                        <p className="mt-1.5 text-xs text-[#C85558] bg-[rgba(200,85,88,0.1)] border border-[#C85558]/30 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Já existe <strong>{duplicadoExato.nome}</strong> cadastrado neste setor.</span>
                        </p>
                    )}
                    {!duplicadoExato && parecidos.length > 0 && (
                        <p className="mt-1.5 text-[11px] text-[#C99A4A] bg-[rgba(201,154,74,0.1)] border border-[#C99A4A]/35 rounded-lg px-2.5 py-1.5">
                            Atenção — já existem itens parecidos: {parecidos.map((p) => `${p.nome} (${unidadeEstoque(p)})`).join(', ')}.
                        </p>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Setor</label>
                        {isProgrammerLocked ? (
                            <div className="px-3 py-2 rounded-lg border border-[#262A33] bg-[#111318] text-sm text-[#9DA2AE]">
                                {labelSetorEstoque(lockedSector)}
                            </div>
                        ) : (
                            <AppSelect value={setor} onChange={(e) => setSetor(e.target.value)} sheetTitle="Setor" className={inputCls}>
                                {listaSetores.map((s) => (
                                    <option key={s.id} value={s.id}>{s.label || s.curto}</option>
                                ))}
                            </AppSelect>
                        )}
                        {setorIncompativelComCiclo && (
                            <p className="text-[11px] text-[#C85558] mt-1">
                                Em uso em máquina de {setoresComCicloAberto.map(labelSetorEstoque).join(', ')} — mantenha o setor compatível ou selecione Todos.
                            </p>
                        )}
                    </div>
                    <div>
                        <label className={labelCls}>Unidade de controle</label>
                        <AppSelect value={unidade} onChange={(e) => setUnidade(e.target.value)} sheetTitle="Unidade" className={inputCls} disabled={unidadeTravada}>
                            {UNIDADES_ESTOQUE.map((u) => (
                                <option key={u.id} value={u.id}>{u.label}</option>
                            ))}
                        </AppSelect>
                        {unidadeTravada && (
                            <p className="text-[11px] text-[#565B68] mt-1">
                                Bloqueada: o item tem saldo ou histórico. Para outra unidade, cadastre um novo item.
                            </p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Alerta mínimo ({unidade})</label>
                        <input
                            type="number"
                            min="0"
                            step={stepUnidadeEstoque(unidade)}
                            value={alertaMinimo}
                            onChange={(e) => setAlertaMinimo(e.target.value)}
                            required
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Custo unitário R$ (opcional)</label>
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={custoUnitario}
                            onChange={(e) => setCustoUnitario(e.target.value)}
                            placeholder="Ex: 280.00"
                            className={inputCls}
                        />
                    </div>
                </div>

                <div>
                    <label className={labelCls}>Embalagem / Especificação (opcional)</label>
                    <input
                        type="text"
                        value={especificacao}
                        onChange={(e) => setEspecificacao(e.target.value)}
                        placeholder={placeholderEspecificacaoInsumo(setorEfetivo, unidade)}
                        className={inputCls}
                    />
                    <p className="text-[11px] text-[#565B68] mt-1">
                        O saldo atual só muda por Entrada, Saída ou Ajuste para manter o histórico auditável.
                    </p>
                </div>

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
                        disabled={salvando || !nome.trim() || !!duplicadoExato}
                        className="px-5 py-2 text-sm font-semibold bg-kanban-amber hover:bg-[#c46d32] text-[#111318] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {salvando ? 'Salvando...' : 'Salvar'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
