import { useEffect, useState } from 'react';
import {
  Table, Button, Space, Input, Select, Row, Col, Typography,
  Popconfirm, message, Tag, Tooltip, Card, Statistic,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined, CheckOutlined, FilePdfOutlined } from '@ant-design/icons';
import type { Lancamento, TipoLancamento, StatusLancamento } from '../../types';
import { useLancamentosStore } from '../../stores/useLancamentosStore';
import { useObrasStore } from '../../stores/useObrasStore';
import { formatarMoeda, formatarData, hoje, titleCase } from '../../utils';
import LancamentoForm from './LancamentoForm';

const { Title, Text } = Typography;

const STATUS_COLOR: Record<StatusLancamento, string> = {
  pendente:  'gold',
  pago:      'green',
  parcial:   'cyan',
  vencido:   'red',
  cancelado: 'default',
};

const STATUS_LABEL: Record<StatusLancamento, string> = {
  pendente:  'Pendente',
  pago:      'Pago',
  parcial:   'Parcial',
  vencido:   'Vencido',
  cancelado: 'Cancelado',
};

function gerarPdfObra(lancamentos: Lancamento[], obraNome: string, tipo: TipoLancamento) {
  const titulo = tipo === 'despesa' ? 'Contas a Pagar' : 'Contas a Receber';
  const totalPago     = lancamentos.filter(l => l.status === 'pago').reduce((s, l) => s + l.valor, 0);
  const totalPendente = lancamentos.filter(l => ['pendente','vencido','parcial'].includes(l.status)).reduce((s, l) => s + l.valor, 0);
  const totalGeral    = lancamentos.filter(l => l.status !== 'cancelado').reduce((s, l) => s + l.valor, 0);

  const fmtD = (d?: string) => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—';
  const fmtM = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const statusLabel: Record<string, string> = { pendente: 'Pendente', pago: 'Pago', parcial: 'Parcial', vencido: 'Vencido', cancelado: 'Cancelado' };
  const statusColor: Record<string, string> = { pendente: '#faad14', pago: '#52c41a', parcial: '#13c2c2', vencido: '#ff4d4f', cancelado: '#aaa' };

  const linhas = lancamentos
    .filter(l => l.status !== 'cancelado')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .map(l => `
      <tr>
        <td>${titleCase(l.descricao)}${l.categoria ? `<br><small style="color:#666">${l.categoria}</small>` : ''}</td>
        <td style="text-align:center">${fmtD(l.vencimento)}</td>
        <td style="text-align:center">${l.pagamento ? fmtD(l.pagamento) : '—'}</td>
        <td style="text-align:right;font-weight:700">${fmtM(l.valor)}</td>
        <td style="text-align:center"><span style="background:${statusColor[l.status]};color:#fff;padding:2px 8px;border-radius:4px;font-size:11px">${statusLabel[l.status]}</span></td>
        <td style="font-size:11px;color:#555">${l.prestadorNome || l.funcionarioNome || l.socioNome || '—'}</td>
      </tr>`).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
  <title>${titulo} — ${obraNome}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; color: #222; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 13px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #1a3c6e; color: #fff; padding: 8px; text-align: left; }
    td { padding: 7px 8px; border-bottom: 1px solid #eee; vertical-align: middle; }
    tr:nth-child(even) td { background: #f8f8f8; }
    .totais { margin-top: 20px; display: flex; gap: 24px; }
    .tot-box { border: 1px solid #ddd; border-radius: 6px; padding: 10px 18px; min-width: 160px; }
    .tot-label { font-size: 11px; color: #666; margin-bottom: 2px; }
    .tot-valor { font-size: 17px; font-weight: 700; }
    .rodape { margin-top: 24px; font-size: 10px; color: #aaa; text-align: center; }
    @media print { @page { margin: 15mm; } }
  </style></head><body>
  <h1>${titulo} — ${obraNome}</h1>
  <div class="sub">Gerado em ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}</div>
  <table>
    <thead><tr><th>Descrição</th><th style="text-align:center">Vencimento</th><th style="text-align:center">Pagamento</th><th style="text-align:right">Valor</th><th style="text-align:center">Status</th><th>Favorecido</th></tr></thead>
    <tbody>${linhas || '<tr><td colspan="6" style="text-align:center;color:#aaa;padding:20px">Nenhum lançamento encontrado</td></tr>'}</tbody>
  </table>
  <div class="totais">
    <div class="tot-box"><div class="tot-label">Total Pago</div><div class="tot-valor" style="color:#52c41a">${fmtM(totalPago)}</div></div>
    <div class="tot-box"><div class="tot-label">Total Pendente</div><div class="tot-valor" style="color:#faad14">${fmtM(totalPendente)}</div></div>
    <div class="tot-box"><div class="tot-label">Total Geral</div><div class="tot-valor">${fmtM(totalGeral)}</div></div>
  </div>
  <div class="rodape">Construbox &bull; ${lancamentos.filter(l => l.status !== 'cancelado').length} lançamento(s)</div>
  </body></html>`;

  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

interface Props { tipo: TipoLancamento; }

export default function FinanceiroPage({ tipo }: Props) {
  const { lancamentos, loading, fetch, upsert, remove } = useLancamentosStore();
  const { obras, fetch: fetchObras } = useObrasStore();
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<StatusLancamento | ''>('');
  const [filtroObra, setFiltroObra] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lancEdit, setLancEdit] = useState<Lancamento | null>(null);

  const isReceita = tipo === 'receita';
  const titulo = isReceita ? 'Contas a Receber' : 'Contas a Pagar';

  useEffect(() => { fetch(); fetchObras(); }, []);

  // Auto-marcar como vencido
  const lista = lancamentos
    .filter(l => l.tipo === tipo)
    .map(l => {
      if (l.status === 'pendente' && l.vencimento < hoje()) return { ...l, status: 'vencido' as StatusLancamento };
      return l;
    });

  const filtrado = lista.filter(l => {
    const matchBusca = !busca || l.descricao.toLowerCase().includes(busca.toLowerCase()) ||
      (l.obraNome || '').toLowerCase().includes(busca.toLowerCase());
    const matchStatus = !filtroStatus || l.status === filtroStatus;
    const matchObra = !filtroObra || l.obraId === filtroObra;
    return matchBusca && matchStatus && matchObra;
  });

  async function marcarPago(l: Lancamento) {
    await upsert({ ...l, status: 'pago', pagamento: hoje() });
    message.success('Marcado como pago!');
  }

  // ── Totais ─────────────────────────────────────────────────────────────────
  const totalPendente = lista.filter(l => l.status === 'pendente').reduce((s, l) => s + l.valor, 0);
  const totalVencido  = lista.filter(l => l.status === 'vencido').reduce((s, l) => s + l.valor, 0);
  const totalPago     = lista.filter(l => l.status === 'pago').reduce((s, l) => s + l.valor, 0);
  const totalGeral    = lista.filter(l => l.status !== 'cancelado').reduce((s, l) => s + l.valor, 0);

  const columns: ColumnsType<Lancamento> = [
    { title: 'Descrição', dataIndex: 'descricao',
      render: (desc: string, r) => (
        <div>
          <Text strong>{titleCase(desc)}</Text>
          {r.obraNome && <div><Text type="secondary" style={{ fontSize: 12 }}>{r.obraNome}</Text></div>}
          {r.categoria && <Tag style={{ marginTop: 2, fontSize: 11 }}>{r.categoria}</Tag>}
        </div>
      ),
    },
    { title: 'Valor', dataIndex: 'valor', width: 130,
      sorter: (a, b) => a.valor - b.valor,
      render: (v: number) => <Text strong>{formatarMoeda(v)}</Text> },
    { title: 'Vencimento', dataIndex: 'vencimento', width: 120,
      sorter: (a, b) => a.vencimento.localeCompare(b.vencimento),
      render: (d: string) => formatarData(d) },
    { title: 'Pagamento', dataIndex: 'pagamento', width: 120,
      render: (d: string) => d ? formatarData(d) : <Text type="secondary">—</Text> },
    { title: 'Status', dataIndex: 'status', width: 110,
      render: (s: StatusLancamento) => <Tag color={STATUS_COLOR[s]}>{STATUS_LABEL[s]}</Tag> },
    { title: 'Ações', key: 'acoes', width: 120,
      render: (_, r) => (
        <Space size={4}>
          {r.status !== 'pago' && (
            <Tooltip title={isReceita ? 'Marcar como recebido' : 'Marcar como pago'}>
              <Button type="text" icon={<CheckOutlined />} style={{ color: '#52c41a' }} onClick={() => marcarPago(r)} />
            </Tooltip>
          )}
          <Tooltip title="Editar">
            <Button type="text" icon={<EditOutlined />} onClick={() => { setLancEdit(r); setDrawerOpen(true); }} />
          </Tooltip>
          <Popconfirm title="Excluir lançamento?" onConfirm={async () => { await remove(r.id); message.success('Removido.'); }}>
            <Tooltip title="Excluir">
              <Button type="text" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
        <Col><Title level={4} style={{ margin: 0 }}>{titulo}</Title></Col>
        <Col>
          <Space>
            {filtroObra && (
              <Button
                icon={<FilePdfOutlined />}
                onClick={() => {
                  const obraNome = obras.find(o => o.id === filtroObra)?.nome ?? 'Obra';
                  const porObra = filtrado.filter(l => l.obraId === filtroObra || !filtroObra);
                  gerarPdfObra(porObra, obraNome, tipo);
                }}
              >
                PDF desta obra
              </Button>
            )}
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { setLancEdit(null); setDrawerOpen(true); }}>
              {isReceita ? 'Nova receita' : 'Nova despesa'}
            </Button>
          </Space>
        </Col>
      </Row>

      <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Pendente" value={formatarMoeda(totalPendente)}
              valueStyle={{ color: '#faad14', fontSize: 18 }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Vencido" value={formatarMoeda(totalVencido)}
              valueStyle={{ color: '#ff4d4f', fontSize: 18 }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={isReceita ? 'Recebido' : 'Pago'} value={formatarMoeda(totalPago)}
              valueStyle={{ color: '#52c41a', fontSize: 18 }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Total geral" value={formatarMoeda(totalGeral)}
              valueStyle={{ fontSize: 18 }} />
          </Card>
        </Col>
      </Row>

      <Row gutter={12} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={9}>
          <Input prefix={<SearchOutlined />} placeholder="Buscar por descrição ou obra..." value={busca}
            onChange={e => setBusca(e.target.value)} allowClear />
        </Col>
        <Col xs={24} sm={8}>
          <Select style={{ width: '100%' }} placeholder="Filtrar por obra" allowClear showSearch
            optionFilterProp="label"
            options={obras.map(o => ({ value: o.id, label: o.nome }))}
            value={filtroObra || undefined}
            onChange={v => setFiltroObra(v || '')} />
        </Col>
        <Col xs={24} sm={7}>
          <Select style={{ width: '100%' }} placeholder="Filtrar por status" allowClear
            options={Object.entries(STATUS_LABEL).map(([v, l]) => ({ value: v, label: l }))}
            value={filtroStatus || undefined} onChange={v => setFiltroStatus((v || '') as StatusLancamento | '')} />
        </Col>
      </Row>

      <Table dataSource={filtrado} columns={columns} rowKey="id" loading={loading} size="middle"
        rowClassName={r => r.status === 'vencido' ? 'row-vencido' : ''}
        pagination={{ pageSize: 25, showTotal: t => `${t} lançamento(s)` }}
        locale={{ emptyText: `Nenhum lançamento encontrado.` }} />

      <LancamentoForm tipo={tipo} lancamento={lancEdit} open={drawerOpen}
        onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
