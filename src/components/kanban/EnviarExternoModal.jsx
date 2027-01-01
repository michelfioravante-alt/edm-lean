import React, { useState } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { TIPOS_SERVICO_EXTERNO, rotuloTipoServicoExterno } from '../../constants/osWorkflow';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { formatarMoedaDigitacao, parseMoedaBr } from '../../utils/formatters';
import AppSelect from '../common/AppSelect';

export default function EnviarExternoModal({ isOpen, onClose, onConfirm, fornecedores }) {
    const [fornecedorId, setFornecedorId] = useState('');
    const [tipo, setTipo] = useState('tratamento');
    const [custoTexto, setCustoTexto] = useState('');
    const notificarApp = useAppStore((s) => s.notificarApp);
    const isAdmin = useAuthStore((s) => s.role === 'admin');

    if (!isOpen) return null;

    const handle = () => {
        const f = (fornecedores || []).find((x) => x.id === fornecedorId);
        if (!f) {
            notificarApp('Selecione o fornecedor.', 'aviso');
            return;
        }
        const custoNum = isAdmin && custoTexto.trim() ? parseMoedaBr(custoTexto) : null;
        onConfirm({
            fornecedor_id: f.id,
            fornecedor_nome: f.nome,
            tipo_servico_externo: tipo,
            custo_externo: custoNum && custoNum > 0 ? custoNum : null,
            enviado_em: new Date().toISOString(),
        });
        setCustoTexto('');
        onClose();
    };

    const inputCls = 'w-full px-3 py-2 border border-[#262A33] bg-[#111318] rounded-[7px] text-[13px] text-[#E7E9ED] placeholder-[#565B68] focus:outline-none focus:border-[#D97D3D]';
    const labelCls = 'block text-[10px] font-semibold uppercase tracking-wider text-[#7B808F] mb-1.5';

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Enviar ao terceiro" maxWidth="max-w-md">
            <div className="space-y-3.5">
                <p className="text-xs text-[#7B808F]">
                    Registra quem recebeu a peça, a data de saída e, se quiser, o valor do serviço terceiro.
                </p>
                <div>
                    <label className={labelCls}>Fornecedor *</label>
                    <AppSelect
                        value={fornecedorId}
                        onChange={(e) => setFornecedorId(e.target.value)}
                        className={inputCls}
                    >
                        <option value="">— Selecionar —</option>
                        {(fornecedores || []).map((f) => (
                            <option key={f.id} value={f.id}>
                                {f.nome}{f.tipo ? ` (${rotuloTipoServicoExterno(f.tipo)})` : ''}
                            </option>
                        ))}
                    </AppSelect>
                    {(!fornecedores || !fornecedores.length) && (
                        <p className="text-[10.5px] text-[#C99A4A] mt-1">
                            Cadastre fornecedores em Clientes &amp; Fornecedores → Fornecedores.
                        </p>
                    )}
                </div>
                <div className={`grid ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                    <div>
                        <label className={labelCls}>Serviço</label>
                        <AppSelect
                            value={tipo}
                            onChange={(e) => setTipo(e.target.value)}
                            className={inputCls}
                        >
                            {TIPOS_SERVICO_EXTERNO.map((t) => (
                                <option key={t.id} value={t.id}>{t.label}</option>
                            ))}
                        </AppSelect>
                    </div>
                    {isAdmin && (
                        <div>
                            <label className={labelCls}>Custo do serviço R$ (opc.)</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={custoTexto}
                                onChange={(e) => setCustoTexto(formatarMoedaDigitacao(e.target.value))}
                                placeholder="0,00"
                                className={`${inputCls} font-mono`}
                            />
                        </div>
                    )}
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[#262A33]">
                    <Button variant="secondary" size="sm" onClick={onClose}>Cancelar</Button>
                    <Button variant="primary" size="sm" onClick={handle}>Confirmar envio</Button>
                </div>
            </div>
        </Modal>
    );
}
