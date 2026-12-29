import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCardLinkIndex,
  buildEndpointMarkerPath,
  CARD_LINK_KINDS,
  computeNetworkFlowLayout,
  computeTransitiveHops,
  getCardLinkMeta,
  routeOrthogonalGridLinks,
  type CardBox,
} from './cardLinks.ts';
import type { CardLink } from '../types/index.ts';

test('buildCardLinkIndex unifies 1+5+1 chain into ONE 7-card transitive network', () => {
  const docs = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd_isolated'];
  const links: CardLink[] = [
    // d1 linked to 5 cards (d2..d6)
    { id: 'l1', sourceId: 'd1', targetId: 'd2', kind: 'oneToMany', label: 'ветка' },
    { id: 'l2', sourceId: 'd1', targetId: 'd3', kind: 'oneToMany' },
    { id: 'l3', sourceId: 'd1', targetId: 'd4', kind: 'oneToMany' },
    { id: 'l4', sourceId: 'd1', targetId: 'd5', kind: 'oneToMany' },
    { id: 'l5', sourceId: 'd1', targetId: 'd6', kind: 'oneToMany' },
    // d7 linked to d1 (or to d6!) -> ALL 7 cards must form ONE connected network!
    { id: 'l6', sourceId: 'd7', targetId: 'd1', kind: 'oneToOne', label: 'источник' },
  ];

  const idx = buildCardLinkIndex(docs, links);
  assert.equal(idx.networks.length, 1);
  assert.equal(idx.networks[0].nodeIds.length, 7);
  assert.equal(idx.networkByNodeId.get('d7')?.id, idx.networkByNodeId.get('d6')?.id);
  assert.equal(idx.networkByNodeId.get('d_isolated'), undefined);

  // Transitive hops from d7 reach d1 in 1 hop and d2..d6 in 2 hops!
  const hops = computeTransitiveHops(idx, 'd7');
  assert.equal(hops.get('d7'), 0);
  assert.equal(hops.get('d1'), 1);
  assert.equal(hops.get('d6'), 2);
  assert.equal(hops.size, 7);
});

test('routeOrthogonalGridLinks routes non-adjacent same-row and cross-row links cleanly in gutters without diagonal cuts', () => {
  const rects = new Map<string, CardBox>([
    ['c1', { id: 'c1', left: 20, top: 30, right: 240, bottom: 160, cx: 130, cy: 95, w: 220, h: 130 }],
    ['c2', { id: 'c2', left: 270, top: 30, right: 490, bottom: 160, cx: 380, cy: 95, w: 220, h: 130 }],
    ['c3', { id: 'c3', left: 520, top: 30, right: 740, bottom: 160, cx: 630, cy: 95, w: 220, h: 130 }],
    ['c4', { id: 'c4', left: 20, top: 192, right: 240, bottom: 322, cx: 130, cy: 257, w: 220, h: 130 }],
    ['c5', { id: 'c5', left: 520, top: 192, right: 740, bottom: 322, cx: 630, cy: 257, w: 220, h: 130 }],
  ]);

  const links: CardLink[] = [
    { id: 'e1', sourceId: 'c1', targetId: 'c3', kind: 'oneToMany' }, // skips c2 -> must route ABOVE row 0
    { id: 'e2', sourceId: 'c1', targetId: 'c5', kind: 'manyToMany' }, // crosses from row 0 col 0 -> row 1 col 2 in gutter between rows
  ];
  const routed = routeOrthogonalGridLinks(links, rects, 22);
  assert.equal(routed.length, 2);
  // e1 routes through top gutter above row 0 (my < c2.top)
  assert.ok(routed[0].my < 30, `Expected e1 bus above row 0, got my=${routed[0].my}`);
  // e2 routes strictly through horizontal gutter between row 0 (bottom=160) and row 1 (top=192)
  assert.ok(routed[1].my > 160 && routed[1].my < 192, `Expected e2 bus inside row gutter (160..192), got my=${routed[1].my}`);
});

test('computeNetworkFlowLayout places all 7 chained cards without overlaps inside one network frame', () => {
  const docs = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];
  const links: CardLink[] = [
    { id: 'l1', sourceId: 'd7', targetId: 'd1', kind: 'oneToOne' },
    { id: 'l2', sourceId: 'd1', targetId: 'd2', kind: 'oneToMany' },
    { id: 'l3', sourceId: 'd1', targetId: 'd3', kind: 'oneToMany' },
    { id: 'l4', sourceId: 'd1', targetId: 'd4', kind: 'oneToMany' },
    { id: 'l5', sourceId: 'd1', targetId: 'd5', kind: 'oneToMany' },
    { id: 'l6', sourceId: 'd1', targetId: 'd6', kind: 'oneToMany' },
  ];
  const idx = buildCardLinkIndex(docs, links);
  const layout = computeNetworkFlowLayout(docs, idx);
  assert.equal(layout.frames.length, 1);
  assert.equal(layout.frames[0].network.nodeIds.length, 7);
  // Tiers: d7 (0) -> d1 (1) -> d2..d6 (2)
  assert.equal(layout.positions.d7.tier, 0);
  assert.equal(layout.positions.d1.tier, 1);
  assert.equal(layout.positions.d2.tier, 2);
  assert.ok(layout.positions.d1.x > layout.positions.d7.x + 236);
  assert.ok(layout.positions.d2.x > layout.positions.d1.x + 236);
});

test('all 4 cardinality kinds have distinct markers and buildEndpointMarkerPath produces valid SVG', () => {
  assert.equal(CARD_LINK_KINDS.length, 4);
  assert.equal(getCardLinkMeta('oneToOne').sourceMarker, 'one');
  assert.equal(getCardLinkMeta('oneToOne').targetMarker, 'one');
  assert.equal(getCardLinkMeta('oneToMany').sourceMarker, 'one');
  assert.equal(getCardLinkMeta('oneToMany').targetMarker, 'many');
  assert.equal(getCardLinkMeta('manyToOne').sourceMarker, 'many');
  assert.equal(getCardLinkMeta('manyToOne').targetMarker, 'one');
  assert.equal(getCardLinkMeta('manyToMany').sourceMarker, 'many');
  assert.equal(getCardLinkMeta('manyToMany').targetMarker, 'many');

  const onePath = buildEndpointMarkerPath(100, 50, 1, 0, 'one');
  const manyPath = buildEndpointMarkerPath(100, 50, -1, 0, 'many');
  assert.ok(onePath.startsWith('M ') && onePath.includes('L '));
  assert.ok(manyPath.startsWith('M ') && manyPath.split('M ').length === 4);
});
