import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BaseEdge, getNodesBounds, getSmoothStepPath, getViewportForBounds, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react';
import { ChevronDown, ChevronRight, Maximize, Minus, Plus, RotateCcw, ScanLine, X } from 'lucide-react';
import { Partnership } from './BranchView';
import { getLineage, personName, type ChartFocus, type Family, type Lineage, type Union } from './family';
import { PersonButton } from './Profile';
import type { RelationshipPath } from './relationships';
import '@xyflow/react/dist/style.css';

const nodeWidth = 263;
const columnStep = 340;
const rowGap = 16;
const parentEdgeGap = 14;

type Highlight = {
  people: Set<string>;
  endpoints: Set<string>;
  unions: Set<string>;
  edges: Set<string>;
};

type HouseholdNode = Node<{
  lineage: Lineage;
  family: Family;
  onSelect: (id: string) => void;
  childrenControl?: { open: boolean; toggle: () => void };
  highlight?: Highlight;
}, 'household'>;
type GenerationNode = Node<{ generation: number }, 'generation'>;
type ChartNode = HouseholdNode | GenerationNode;
type ParentEdge = Edge<{ householdRight: number }, 'parent'>;

function hasParentCard(union: Union, index: number) {
  return index === 0 || union.people.length === 2;
}

function Household({ data }: NodeProps<HouseholdNode>) {
  const { lineage, family, onSelect, childrenControl, highlight } = data;
  const directChildGroups = childrenControl?.open
    ? lineage.households.filter(({ union, children }, index) => !hasParentCard(union, index) && children.length > 0)
    : [];

  function nameButton(id: string) {
    const emphasis = highlight?.endpoints.has(id) ? 'endpoint' : highlight?.people.has(id) ? 'path' : undefined;
    return <PersonButton person={family.people[id]} onClick={() => onSelect(id)} highlight={emphasis} />;
  }

  return (
    <div className={childrenControl?.open ? 'chart-household children-open' : 'chart-household'}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {lineage.households.length === 0 && nameButton(lineage.personId)}
      {lineage.households.map(({ union, children }, index) => {
        if (!hasParentCard(union, index)) return null;
        const partnerId = union.people[1];
        const hasDirectChildren = index === 0 && directChildGroups.length > 0;
        return (
          <div className={partnerId ? 'chart-household-row chart-couple couple' : 'chart-household-row'} key={union.id}
            style={hasDirectChildren ? { marginBottom: parentEdgeGap } : undefined}
            data-route-partnership={highlight?.unions.has(union.id) || undefined}>
            {hasDirectChildren ? (
              <div className="chart-parent-card">
                {nameButton(lineage.personId)}
                {directChildGroups.map(({ union: childGroup }) => (
                  <Handle key={childGroup.id} id={childGroup.id} type="source" position={Position.Bottom} isConnectable={false} />
                ))}
              </div>
            ) : nameButton(lineage.personId)}
            {partnerId && <><Partnership status={union.status} />{nameButton(partnerId)}</>}
            {children.length > 0 && (
              <Handle id={union.id} type="source" position={Position.Right} isConnectable={false} />
            )}
          </div>
        );
      })}
      {childrenControl && (
        <button className="chart-branch-button nodrag" type="button"
          aria-expanded={childrenControl.open} onClick={childrenControl.toggle}>
          {childrenControl.open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {childrenControl.open ? '子どもをたたむ' : '子どもを表示'}
        </button>
      )}
    </div>
  );
}

function Generation({ data }: NodeProps<GenerationNode>) {
  return <div className="chart-generation">第{data.generation}世代</div>;
}

function ParentConnection({ id, sourceX, sourceY, targetX, targetY, targetPosition, data, style }: EdgeProps<ParentEdge>) {
  const exitX = data?.householdRight ?? sourceX;
  const exitY = sourceY + parentEdgeGap / 2;
  const [outsidePath] = getSmoothStepPath({
    sourceX: exitX,
    sourceY: exitY,
    sourcePosition: Position.Right,
    targetX,
    targetY,
    targetPosition,
  });
  const path = `M ${sourceX} ${sourceY} V ${exitY} H ${exitX} ${outsidePath}`;
  return <BaseEdge id={id} path={path} interactionWidth={0} style={{ ...style, pointerEvents: 'none' }} />;
}

const nodeTypes = { household: Household, generation: Generation };
const edgeTypes = { parent: ParentConnection };

function indexHouseholds(root: Lineage) {
  const ancestorsByPerson = new Map<string, string[]>();
  const expandable = new Set<string>();

  function visit(unit: Lineage, ancestors: string[]) {
    ancestorsByPerson.set(unit.personId, ancestors);
    const next = [...ancestors, unit.personId];
    for (const { union, children } of unit.households) {
      const partnerId = union.people[1];
      if (partnerId) ancestorsByPerson.set(partnerId, ancestors);
      if (children.length) expandable.add(unit.personId);
      children.forEach((child) => visit(child, next));
    }
  }

  visit(root, []);
  return { ancestorsByPerson, expandable };
}

function routeHighlight(path: RelationshipPath): Highlight {
  const unions = new Set<string>();
  const edges = new Set<string>();
  for (const step of path.steps) {
    if (step.kind === 'partner') unions.add(step.unionId);
    else edges.add(`${step.unionId}-${step.kind === 'parent' ? step.from : step.to}`);
  }
  return { people: new Set(path.people), endpoints: new Set([path.people[0], path.people.at(-1)!]), unions, edges };
}

type Size = {
  height: number;
  total: number;
  children: { union: Union; child: Lineage; size: Size; direct: boolean }[];
};

function buildDiagram(family: Family, root: Lineage, expanded: Set<string>, toggle: (id: string) => void,
  onSelect: (id: string) => void, highlight?: Highlight) {
  const nodes: ChartNode[] = [];
  const edges: Edge[] = [];
  const branchNodes = new Map<string, string[]>();
  const personNodes = new Map<string, string>();
  const branchByRoot = new Map(family.branches.map((branch) => [branch.root, branch.id]));
  let maxGeneration = 1;

  function measure(unit: Lineage): Size {
    const canExpand = unit.households.some(({ children }) => children.length > 0);
    const rows = unit.households.filter(({ union }, index) => hasParentCard(union, index)).length;
    const children = expanded.has(unit.personId) ? unit.households.flatMap(({ union, children: kids }, index) =>
      kids.map((child) => ({ union, child, size: measure(child), direct: !hasParentCard(union, index) }))) : [];
    const height = 4 + Math.max(1, rows) * 52 + (canExpand ? 34 : 0)
      + (children.some(({ direct }) => direct) ? parentEdgeGap : 0);
    return { height, total: Math.max(height, children.reduce((sum, child) => sum + child.size.total + rowGap, -rowGap)), children };
  }

  function place(unit: Lineage, size: Size, y: number, depth: number, parentBranch?: string) {
    const id = `person-${unit.personId}`;
    const branchId = branchByRoot.get(unit.personId) ?? parentBranch;
    const x = (depth - 1) * columnStep;
    const hasChildren = unit.households.some(({ children }) => children.length > 0);
    const childrenControl = hasChildren ? { open: expanded.has(unit.personId), toggle: () => toggle(unit.personId) } : undefined;

    maxGeneration = Math.max(maxGeneration, depth);
    nodes.push({
      id, type: 'household', style: { width: nodeWidth }, initialWidth: nodeWidth, initialHeight: size.height,
      position: { x, y: y + (size.total - size.height) / 2 },
      data: { lineage: unit, family, onSelect, childrenControl, highlight },
    });
    if (branchId) {
      const members = branchNodes.get(branchId) ?? [];
      members.push(id);
      branchNodes.set(branchId, members);
    }
    personNodes.set(unit.personId, id);
    for (const { union } of unit.households) {
      const partnerId = union.people[1];
      if (partnerId) personNodes.set(partnerId, id);
    }

    let childY = y;
    for (const { union, child, size: childSize, direct } of size.children) {
      place(child, childSize, childY, depth + 1, branchId);
      childY += childSize.total + rowGap;
      const former = union.status === 'divorced';
      const edgeId = `${union.id}-${child.personId}`;
      const onPath = highlight?.edges.has(edgeId);
      edges.push({
        id: edgeId, source: id, sourceHandle: union.id, target: `person-${child.personId}`,
        type: direct ? 'parent' : 'smoothstep',
        data: direct ? { householdRight: x + nodeWidth } : undefined,
        zIndex: onPath ? 2 : direct ? 1 : 0,
        className: onPath ? 'relationship-path-edge' : undefined,
        style: { stroke: onPath ? '#8f3223' : former ? '#a44734' : '#998b69', strokeWidth: onPath ? 3.5 : 1.5,
          strokeDasharray: former ? '5 4' : undefined },
        focusable: false,
      });
    }
  }

  place(root, measure(root), 0, 1);
  for (let generation = 1; generation <= maxGeneration; generation += 1) {
    nodes.push({
      id: `generation-${generation}`, type: 'generation', style: { width: nodeWidth }, initialWidth: nodeWidth, initialHeight: 37,
      position: { x: (generation - 1) * columnStep, y: -62 }, data: { generation },
    });
  }

  return { nodes, edges, branchNodes, personNodes };
}

function initialViewNodes(nodes: ChartNode[]) {
  const [root] = nodes;
  const centerY = (node: ChartNode) => node.position.y + (node.initialHeight ?? 0) / 2;
  const rootY = centerY(root);
  const [nextGeneration] = nodes
    .filter((node) => node.type === 'household' && node.position.x === columnStep)
    .sort((first, second) => Math.abs(centerY(first) - rootY) - Math.abs(centerY(second) - rootY));
  return nextGeneration ? [root, nextGeneration] : [root];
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
  const framedFocus = useRef<ChartFocus | null>(null);
  const root = useMemo(() => getLineage(family, family.root), [family]);
  const { ancestorsByPerson, expandable } = useMemo(() => indexHouseholds(root), [root]);
  const required = useMemo(() => {
    const reveal = new Set<string>();
    const people = focus.relationship?.people ?? (focus.personId ? [focus.personId] : []);
    for (const id of people) for (const ancestor of ancestorsByPerson.get(id) ?? []) reveal.add(ancestor);
    if (people.length === 0 && focus.branchId) {
      const branch = family.branches.find((item) => item.id === focus.branchId);
      if (branch) {
        for (const ancestor of ancestorsByPerson.get(branch.root) ?? []) reveal.add(ancestor);
        if (expandable.has(branch.root)) reveal.add(branch.root);
      }
    }
    return reveal;
  }, [focus, family.branches, ancestorsByPerson, expandable]);

  const [expanded, setExpanded] = useState(() => new Set(expandable));
  const [previousLayout, setPreviousLayout] = useState<Set<string> | null>(null);
  const flow = useReactFlow<ChartNode, Edge>();

  useEffect(() => {
    setExpanded((current) => [...required].every((id) => current.has(id)) ? current : new Set([...current, ...required]));
  }, [required]);

  const toggle = useCallback((id: string) => {
    if (expanded.has(id) && focus.relationship && required.has(id)) onFocusChange({});
    setExpanded((current) => {
      if (!current.has(id)) return new Set([...current, id]);
      return new Set([...current].filter((open) => open !== id && !ancestorsByPerson.get(open)?.includes(id)));
    });
  }, [ancestorsByPerson, expanded, focus.relationship, onFocusChange, required]);

  const highlight = useMemo(() => focus.relationship ? routeHighlight(focus.relationship) : undefined, [focus.relationship]);
  const graph = useMemo(() => buildDiagram(family, root, expanded, toggle, onSelect, highlight),
    [family, root, expanded, toggle, onSelect, highlight]);

  useEffect(() => {
    if (!flow.viewportInitialized) return;
    const isNewFocus = framedFocus.current !== focus;
    if (isNewFocus && [...required].some((id) => !expanded.has(id))) return;

    const routeIds = focus.relationship?.people.map((id) => graph.personNodes.get(id));
    const route = routeIds?.every(Boolean) ? routeIds : undefined;
    const target = focus.personId ? graph.personNodes.get(focus.personId) : undefined;
    const branch = focus.branchId ? graph.branchNodes.get(focus.branchId) : undefined;
    const selected = route ?? (target ? [target] : branch);
    const ids = selected ? new Set(selected) : undefined;
    const nodes = ids
      ? graph.nodes.filter((node) => ids.has(node.id))
      : previousLayout || !isNewFocus ? graph.nodes : initialViewNodes(graph.nodes);

    const frame = requestAnimationFrame(() => {
      const area = canvas.current;
      if (!area) return;
      const bounds = getNodesBounds(nodes);
      const viewport = getViewportForBounds(bounds, area.clientWidth, area.clientHeight, 0.06, target ? 1.15 : 1, 0.12);
      const duration = framedFocus.current ? 220 : 0;
      framedFocus.current = focus;
      void flow.setViewport(viewport, { duration });
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded, focus, graph, flow, previousLayout, required]);

  return (
    <div className="chart">
      <div className="chart-toolbar">
        <div><h3>全体図</h3><p>左から世代順</p></div>
        <button type="button" className="button button-outline" onClick={() => {
          if (previousLayout) {
            setExpanded(previousLayout);
            setPreviousLayout(null);
          } else {
            setPreviousLayout(expanded);
            setExpanded(expandable);
          }
          onFocusChange({});
        }}>
          {previousLayout
            ? <><RotateCcw size={16} /> 元の表示に戻す</>
            : <><Maximize size={16} /> 全体を表示</>}
        </button>
      </div>
      {focus.relationship && (
        <div className="chart-route">
          <div>
            <strong>{focus.relationship.label}</strong>
            <p>{personName(family.people[focus.relationship.people[0]])} → {personName(family.people[focus.relationship.people.at(-1)!])}</p>
          </div>
          <button type="button" className="icon-button" aria-label="続柄の強調表示を解除" onClick={() => onFocusChange({})}><X size={20} /></button>
        </div>
      )}
      <div className="chart-canvas" ref={canvas}>
        <ReactFlow<ChartNode, Edge> nodes={graph.nodes} edges={graph.edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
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
