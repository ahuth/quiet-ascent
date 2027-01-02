// One regional sheet plus an independently scaled sheet for each camp-to-camp leg.
// North points right so the long axis of the valley follows the kiosk frame.
function createTrailMapModule() {
  interface TrailMapGraph {
    getGroundHeight(x: number, z: number): number | null;
    getEdge(id: string): { waypoints: XZ[] };
    getNode(id: string): XZ;
    waterways: { points: [number, number][]; innerWidth: number }[];
  }
  type TrailMapCamp = [string, string, string];
  interface TrailMapLeg {
    name: string;
    trail: string[];
    spurs: string[];
    labels?: [number, number, string, boolean?, number?][];
  }
  interface TrailMapBoard {
    id: string;
    note?: unknown;
  }
  interface TrailMapSheet {
    svg: string;
    markers: Map<string, string>;
  }

  // Intersect a coarse terrain grid with elevation planes. Skip unsurveyed land.
  function contours(graph: TrailMapGraph, scale: number, left: number, top: number) {
    const paths = ['', ''];
    const row = (y: number) => Array.from({length:129}, (_,i) =>
      graph.getGroundHeight((y-top)/scale, (left-i*5)/scale));
    let prev = row(0);
    for (let y=5; y<=340; y+=5) {
      const next = row(y);
      for (let i=1; i<next.length; i++) {
        const raw = [prev[i-1],prev[i],next[i],next[i-1]];
        if (raw.some((v): v is null => v === null)) continue;
        const h = raw as number[];
        const low = Math.floor(Math.min(...h)/8)+1, high = Math.floor(Math.max(...h)/8);
        for (let k=low; k<=high; k++) {
          const pts: string[] = [];
          for (let j=0; j<4; j++) {
            const a=h[j], b=h[(j+1)%4];
            if ((a<k*8)===(b<k*8)) continue;
            const t=(k*8-a)/(b-a);
            const x=i*5-5+[t,1,1-t,0][j]*5;
            const z=y-5+[0,t,1,1-t][j]*5;
            pts.push(x.toFixed(1)+','+z.toFixed(1));
          }
          for (let j=0;j<pts.length;j+=2) paths[k%4===0 ? 1 : 0]+='M'+pts[j]+'L'+pts[j+1];
        }
      }
      prev=next;
    }
    return paths.map((d,i)=>`<path d="${d}" fill="none" stroke="#786b48" stroke-opacity=".29" stroke-width="${i ? .85 : .42}"/>`).join('');
  }

  class TrailMap {
    camps: TrailMapCamp[];
    legs: TrailMapLeg[];
    graph: TrailMapGraph;
    pages: (TrailMapSheet | undefined)[];
    page = 0;
    board?: TrailMapBoard;
    constructor(graph: TrailMapGraph, camps: TrailMapCamp[], legs: TrailMapLeg[]) {
      this.camps = camps;
      this.legs = legs;
      this.graph = graph;
      this.pages = [this.draw(0)];
      this.display(0);
      const picker = document.querySelector('#map-sheet') as HTMLSelectElement | null;
      if (picker) {
        legs.forEach((leg,i)=>picker.add(new Option(leg.name,String(i+1))));
        picker.onchange = () => this.display(Number(picker.value),this.board);
      }
    }

    draw(page: number): TrailMapSheet {
      const {graph, camps, legs} = this;
      const selected = page ? [legs[page-1]] : legs;
      const nodes = camps.slice(page ? page-1 : 0,page ? page+1 : undefined);
      const edges = (keys: string[]) => keys.map(key=>graph.getEdge(key).waypoints);
      const main = selected.flatMap(leg=>edges(leg.trail));
      const side = selected.flatMap(leg=>edges(leg.spurs));
      const points = [...main,...side].flat();
      const xs=points.map(p=>p.x), zs=points.map(p=>p.z);
      const scale = Math.min((page ? 516 : 425)/(Math.max(...zs)-Math.min(...zs)), 158/(Math.max(...xs)-Math.min(...xs)));
      const left=(page ? 320 : 272)+scale*(Math.min(...zs)+Math.max(...zs))/2;
      const top=154-scale*(Math.min(...xs)+Math.max(...xs))/2;
      const project = (x: number,z: number): [number, number]=>[Math.round(left-z*scale),Math.round(top+x*scale)];
      const path = (pts: XZ[]) => 'M'+pts.map(p=>project(p.x,p.z).join(',')).join('L');
      const markers = new Map<string, string>();
      let svg = contours(graph,scale,left,top);
      const line = (d: string, color: string, width: number, dash='none') =>
        `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
      for (const w of graph.waterways) {
        const d=path(w.points.map(([x,z])=>({x,z})));
        svg+=line(d,'#83b9c7',Math.max(3,w.innerWidth*scale*1.6));
      }
      const trail=main.map(path).join('');
      svg+=line(trail,'#fffaf0',5)+line(trail,'#bb422f',2.7);
      svg+=line(side.map(path).join(''),'#55432f',1.9,'3 3');
      const label=(x: number, y: number, text: string, fill='#26392e')=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-size="10" font-weight="700" stroke="#f0efda" stroke-width="3" paint-order="stroke">${text}</text>`;
      const labels=selected.flatMap(leg=>leg.labels || []);
      for (const [x,z,name,below,dx=0] of labels) {
        const [u,v]=project(x,z);
        const y=below ? 260 : 56;
        svg+=line(`M${u} ${v}L${u+dx} ${y+(below?-11:5)}`,'#5b715d',.8)+label(u+dx,y,name);
      }
      for (const [id,node,name] of nodes) {
        const p=graph.getNode(node);
        const [x,y]=project(p.x,p.z);
        const transform=`translate(${x} ${y})`;
        markers.set(id,transform);
        svg+=`<g data-camp="${id}" transform="${transform}"><rect x="-7" y="-7" width="14" height="14" rx="3" fill="#24382d" stroke="white"/><path d="M-4 3L0 -4L4 3Z" fill="white"/></g>`;
        svg+=label(x,y+22,name);
      }
      svg+=`<g fill="#293e31" font-weight="700"><text x="19" y="25" font-size="12" letter-spacing="1.3">${page ? selected[0].name.toUpperCase() : 'LOWER MOUNTAIN'}  ·  ${page ? 'SECTION '+page : 'REGIONAL MAP'}</text>
        <text x="619" y="25" text-anchor="end" font-size="11">N  ⟶</text>
        <rect x="14" y="288" width="612" height="38" rx="4" fill="#fbfaf2" opacity=".95"/>
        <g font-size="10"><path d="M29 307h25" stroke="#bb422f" stroke-width="3"/><text x="60" y="311">Trail</text>
        <path d="M110 307h25" stroke="#55432f" stroke-width="2" stroke-dasharray="3 3"/><text x="141" y="311">Side trail</text>
        <path d="M212 307h25" stroke="#70aabc" stroke-width="4"/><text x="243" y="311">Water</text>
        <path d="M431 304v6h${50*scale}v-6" fill="none" stroke="#334735" stroke-width="1.4"/>
        <text x="${431+25*scale}" y="303" text-anchor="middle" font-size="8">50 m</text>
        <text x="613" y="311" text-anchor="end">8 m contours</text></g></g>`;
      return {svg,markers};
    }

    step(delta: number) {
      const count = this.legs.length+1;
      this.display((this.page+delta+count)%count,this.board);
    }

    display(page: number, board?: TrailMapBoard) {
      this.page=page;
      this.board=board;
      const sheet=this.pages[page] || (this.pages[page]=this.draw(page));
      const layer=document.querySelector('#map-terrain');
      if (!layer) return;
      layer.innerHTML=sheet.svg;
      (document.querySelector('#map-sheet') as HTMLSelectElement).value=String(page);
      if (!board) return;
      const here=document.querySelector('#map-you-are-here') as SVGElement;
      const mark=sheet.markers.get(board.id);
      here.style.display=mark ? '' : 'none';
      if (mark) here.setAttribute('transform',mark);
      document.querySelector('#map-pinned-note')?.classList.toggle('hidden',!!page || !board.note);
    }
  }
  return TrailMap;
}
window.QuietAscent.TrailMap = createTrailMapModule();
