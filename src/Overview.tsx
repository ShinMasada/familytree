import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getNodesBounds, getViewportForBounds, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import { ChevronDown, ChevronRight, Maximize, Minus, Plus, RotateCcw, ScanLine } from 'lucide-react';
import { Partnership } from './BranchView';
import { getLineage, type ChartFocus, type Family, type Lineage } from './family';
import { PersonButton } from './Profile';
import '@xyflow/react/dist/style.css';

const nodeWidth = 263;
const columnStep = 340;
const rowGap = 16;

type HouseholdNode = Node<{
  lineage: Lineage;
  family: Family;
  onSelect: (id: string) => void;
  branch?: { collapsed: boolean; toggle: () => void };
}, 'household'>;
type GenerationNode = Node<{ generation: number }, 'generation'>;
type ChartNode = HouseholdNode | GenerationNode;

function Household({ data }: NodeProps<HouseholdNode>) {
  const { lineage, family, onSelect, branch } = data;
  const person = family.people[lineage.personId];

  return (
    <div className="chart-household">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {lineage.households.length === 0 && (
        <PersonButton person={person} onClick={() => onSelect(lineage.personId)} />
      )}
      {lineage.households.map(({ union, partnerId, children }, index) => (
        <div className="chart-couple couple" key={union.id}>
          <PersonButton person={person} onClick={() => onSelect(lineage.personId)} />
          <Partnership status={union.status} />
          <PersonButton person={family.people[partnerId]} onClick={() => onSelect(partnerId)} />
          {children.length > 0 && (
            <Handle id={union.id} type="source" position={Position.Right}
              style={{ top: 28 + index * 52 }} isConnectable={false} />
          )}
        </div>
      ))}
      {branch && (
        <button className="chart-branch-button nodrag nopan" type="button"
          aria-expanded={!branch.collapsed} onClick={branch.toggle}>
          {branch.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          {branch.collapsed ? '子孫を表示' : '子孫をたたむ'}
        </button>
      )}
    </div>
  );
}

function Generation({ data }: NodeProps<GenerationNode>) {
  return <div className="chart-generation">第{data.generation}世代</div>;
}

const nodeTypes = { household: Household, generation: Generation };

function buildDiagram(family: Family, collapsed: Set<string>, toggle: (id: string) => void, onSelect: (id: string) => void) {
  const nodes: ChartNode[] = [];
  const edges: Edge[] = [];
  const branchNodes = new Map<string, string[]>();
  const personNodes = new Map<string, string>();
  const branchByRoot = new Map(family.branches.map((branch) => [branch.root, branch.id]));
  const lineage = getLineage(family, family.root);
  let maxGeneration = 1;

  function measure(unit: Lineage): Size {
    const branchId = branchByRoot.get(unit.personId);
    const hasDescendants = unit.households.some(({ children }) => children.length > 0);
    const isCollapsed = branchId !== undefined && collapsed.has(branchId);
    const height = 4 + Math.max(1, unit.households.length) * 52 + (branchId && hasDescendants ? 34 : 0);
    const children = isCollapsed ? [] : unit.households.flatMap(({ union, children: kids }) =>
      kids.map((child) => ({ union, child, size: measure(child) })));
    return { height, total: Math.max(height, children.reduce((sum, child) => sum + child.size.total + rowGap, -rowGap)), children };
  }

  type Size = {
    height: number;
    total: number;
    children: { union: Family['unions'][number]; child: Lineage; size: Size }[];
  };

  function place(unit: Lineage, size: Size, y: number, depth: number, parentBranch?: string) {
    const id = `person-${unit.personId}`;
    const ownBranch = branchByRoot.get(unit.personId);
    const branchId = ownBranch ?? parentBranch;
    const canCollapse = ownBranch !== undefined && unit.households.some(({ children }) => children.length > 0);
    const branch = canCollapse ? { collapsed: collapsed.has(ownBranch), toggle: () => toggle(ownBranch) } : undefined;

    maxGeneration = Math.max(maxGeneration, depth);
    nodes.push({
      id, type: 'household', style: { width: nodeWidth }, initialWidth: nodeWidth, initialHeight: size.height,
      position: { x: (depth - 1) * columnStep, y: y + (size.total - size.height) / 2 },
      data: { lineage: unit, family, onSelect, branch },
    });
    if (branchId) {
      const members = branchNodes.get(branchId) ?? [];
      members.push(id);
      branchNodes.set(branchId, members);
    }
    personNodes.set(unit.personId, id);
    unit.households.forEach(({ partnerId }) => personNodes.set(partnerId, id));

    let childY = y;
    for (const { union, child, size: childSize } of size.children) {
      place(child, childSize, childY, depth + 1, branchId);
      childY += childSize.total + rowGap;
      const former = union.status === 'divorced';
      edges.push({
        id: `${union.id}-${child.personId}`, source: id, sourceHandle: union.id, target: `person-${child.personId}`,
        type: 'smoothstep', style: { stroke: former ? '#a44734' : '#998b69', strokeWidth: 1.5, strokeDasharray: former ? '5 4' : undefined },
        focusable: false,
      });
    }
  }

  place(lineage, measure(lineage), 0, 1);
  for (let generation = 1; generation <= maxGeneration; generation += 1) {
    nodes.push({
      id: `generation-${generation}`, type: 'generation', style: { width: nodeWidth }, initialWidth: nodeWidth, initialHeight: 37,
      position: { x: (generation - 1) * columnStep, y: -62 }, data: { generation },
    });
  }

  return { nodes, edges, branchNodes, personNodes };
}

type OverviewProps = {
  family: Family;
  branchId: string;
  focus: ChartFocus;
  onFocusChange: (focus: ChartFocus) => void;
  onSelect: (id: string) => void;
};

function Diagram({ family, branchId, focus, onFocusChange, onSelect }: OverviewProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(() => new Set(
    family.branches.filter((branch) => branch.id !== focus.branchId).map((branch) => branch.id),
  ));
  const [previousLayout, setPreviousLayout] = useState<Set<string> | null>(null);
  const flow = useReactFlow<ChartNode, Edge>();
  const ready = flow.viewportInitialized;
  const graph = useMemo(() => buildDiagram(family, collapsed, (id) => setCollapsed((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }), onSelect), [family, collapsed, onSelect]);

  useEffect(() => {
    const id = focus.branchId;
    if (!id) return;
    setCollapsed((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }, [focus]);

  const fitNodes = useCallback((ids: string[], maxZoom: number) => {
    const area = canvas.current;
    if (!area || ids.length === 0) return;
    const selected = new Set(ids);
    const bounds = getNodesBounds(graph.nodes.filter((node) => selected.has(node.id)));
    const viewport = getViewportForBounds(bounds, area.clientWidth, area.clientHeight, 0.06, maxZoom, 0.12);
    void flow.setViewport(viewport, { duration: 220 });
  }, [flow, graph.nodes]);

  useEffect(() => {
    if (!ready) return;
    const target = focus.personId ? graph.personNodes.get(focus.personId) : undefined;
    const branch = focus.branchId ? graph.branchNodes.get(focus.branchId) : undefined;
    const ids = target ? [target] : branch ?? graph.nodes.map((node) => node.id);
    const frame = requestAnimationFrame(() => fitNodes(ids, target ? 1.15 : 1));
    return () => cancelAnimationFrame(frame);
  }, [focus, ready, graph, fitNodes]);

  return (
    <div className="chart">
      <div className="chart-toolbar">
        <div><h3>全体図</h3><p>左から世代順</p></div>
        <button type="button" className="button button-outline" onClick={() => {
          if (previousLayout) {
            setCollapsed(previousLayout);
            setPreviousLayout(null);
          } else {
            setPreviousLayout(collapsed);
            setCollapsed(new Set());
          }
          onFocusChange({});
        }}>
          {previousLayout
            ? <><RotateCcw size={16} /> 元の表示に戻す</>
            : <><Maximize size={16} /> 全体を表示</>}
        </button>
      </div>
      <div className="chart-canvas" ref={canvas}>
        <ReactFlow<ChartNode, Edge> nodes={graph.nodes} edges={graph.edges} nodeTypes={nodeTypes}
          nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false}
          minZoom={0.06} maxZoom={2} zoomOnDoubleClick={false} zoomOnPinch
          zoomOnScroll={false} preventScrolling={false} proOptions={{ hideAttribution: true }} />
        <div className="chart-controls" aria-label="図の操作">
          <button type="button" className="icon-button" aria-label="拡大" onClick={() => void flow.zoomIn({ duration: 160 })}><Plus size={19} /></button>
          <button type="button" className="icon-button" aria-label="縮小" onClick={() => void flow.zoomOut({ duration: 160 })}><Minus size={19} /></button>
          <button type="button" className="icon-button" aria-label="選択中の枝を表示"
            onClick={() => onFocusChange({ branchId })}><ScanLine size={18} /></button>
        </div>
      </div>
    </div>
  );
}

export default function Overview(props: OverviewProps) {
  return <ReactFlowProvider><Diagram {...props} /></ReactFlowProvider>;
}
