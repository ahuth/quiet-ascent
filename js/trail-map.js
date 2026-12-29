// One regional sheet plus an independently scaled sheet for each camp-to-camp leg.
// North points right so the long axis of the valley follows the kiosk frame.
(function (QA) {
  const camps = [
    ['trail-map-base', 'base_camp', 'Base Camp'],
    ['trail-map-woodland', 'woodland_camp', 'Woodland Camp'],
    ['trail-map-slate', 'slate_camp', 'Slate Camp'],
    ['trail-map-rim', 'canyon_rim', 'Canyon Rim Camp'],
    ['trail-map-sunward', 'sunward', 'Sunward Camp'],
  ];
  const legs = [
    {
      name: 'Foothills',
      trail: ['stage1_trailhead','stage2_slopes','stage3_walkway','stage4_woods',
        'stage5_creek','stage6_rock_bends','stage7_upper_river','stage8_reveal_approach'],
      spurs: ['discovery_spur'],
      labels: [[0,-18,'Woodland Creek'],[-24,-84,'Forest nook'],[-2,-125,'Upper River']],
    },
    {
      name: 'Woodland 1',
      trail: ['woodland_descent','fen_walk','alder_bank','reed_walk','slate_rise'],
      spurs: ['alder_spur','limestone_hollow'],
      labels: [[-27,-241,'Rock spur'],[20,-236,'Alder Fen',1],[-25,-354,'Limestone cave'],[40,-356,'Reed beds',1],[6,-402,'Broken stairs']],
    },
    {
      name: 'Woodland 2',
      trail: ['cedar_rise','high_wood'],
      spurs: ['finch_spur'],
      labels: [[0,-530,'River bridge'],[30,-584,'Bird overlook',1,17]],
    },
    {
      name: 'Canyons', trail: ['canyon_trail'], spurs: [],
      labels: [[77,-806,'Willow Creek'],[76,-841,'The Narrows',1],[83,-926,'Sun Basin']],
    },
  ];

  // Intersect a coarse terrain grid with elevation planes. Skip unsurveyed land.
  function contours(graph, scale, left, top) {
    const paths = ['', ''];
    const row = y => Array.from({length:129}, (_,i) =>
      graph.getGroundHeight((y-top)/scale, (left-i*5)/scale));
    let prev = row(0);
    for (let y=5; y<=340; y+=5) {
      const next = row(y);
      for (let i=1; i<next.length; i++) {
        const h = [prev[i-1],prev[i],next[i],next[i-1]];
        if (h.includes(null)) continue;
        const low = Math.floor(Math.min(...h)/8)+1, high = Math.floor(Math.max(...h)/8);
        for (let k=low; k<=high; k++) {
          const pts = [];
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
    constructor(graph) {
      this.graph = graph;
      this.pages = [this.draw(0)];
      this.display(0);
      const picker = document.querySelector('#map-sheet');
      if (picker) {
        legs.forEach((leg,i)=>picker.add(new Option(leg.name,i+1)));
        picker.onchange = () => this.display(Number(picker.value),this.board);
      }
    }

    draw(page) {
      const graph = this.graph;
      const selected = page ? [legs[page-1]] : legs;
      const nodes = camps.slice(page ? page-1 : 0,page ? page+1 : undefined);
      const edges = keys => keys.map(key=>graph.getEdge(key).waypoints);
      const main = selected.flatMap(leg=>edges(leg.trail));
      const side = selected.flatMap(leg=>edges(leg.spurs));
      const points = [...main,...side].flat();
      const xs=points.map(p=>p.x), zs=points.map(p=>p.z);
      const scale = Math.min((page ? 516 : 425)/(Math.max(...zs)-Math.min(...zs)), 158/(Math.max(...xs)-Math.min(...xs)));
      const left=(page ? 320 : 272)+scale*(Math.min(...zs)+Math.max(...zs))/2;
      const top=154-scale*(Math.min(...xs)+Math.max(...xs))/2;
      const project = (x,z)=>[Math.round(left-z*scale),Math.round(top+x*scale)];
      const path = pts => 'M'+pts.map(p=>project(p.x,p.z).join(',')).join('L');
      const markers = new Map();
      let svg = contours(graph,scale,left,top);
      const line = (d,color,width,dash='none') =>
        `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
      for (const w of graph.waterways) {
        const d=path(w.points.map(([x,z])=>({x,z})));
        svg+=line(d,'#83b9c7',Math.max(3,w.innerWidth*scale*1.6));
      }
      // The printed survey predates the washout. Join the two original approaches.
      const bridge = !page || page===3
        ? path([graph.getEdge('cedar_rise').waypoints.slice(-1)[0],graph.getEdge('high_wood').waypoints[0]]) : '';
      const trail=main.map(path).join('')+bridge;
      svg+=line(trail,'#fffaf0',5)+line(trail,'#bb422f',2.7);
      svg+=line(side.map(path).join(''),'#55432f',1.9,'3 3');
      if (bridge) svg+=line(bridge,'#452e24',6)+line(bridge,'#fbedd1',3);
      const label=(x,y,text,fill='#26392e')=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-size="10" font-weight="700" stroke="#f0efda" stroke-width="3" paint-order="stroke">${text}</text>`;
      const labels=page ? selected[0].labels : [[-15,-66,'Foothills'],[-27,-237,'Alder Fen',0,-14],[-25,-354,'Limestone cave'],[0,-530,'Bridge'],[-6,-651,'Upper woods']];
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
        <path d="M310 307h21" stroke="#452e24" stroke-width="6"/><path d="M310 307h21" stroke="#fbedd1" stroke-width="3"/><text x="340" y="311">Bridge</text>
        <path d="M431 304v6h${50*scale}v-6" fill="none" stroke="#334735" stroke-width="1.4"/>
        <text x="${431+25*scale}" y="303" text-anchor="middle" font-size="8">50 m</text>
        <text x="613" y="311" text-anchor="end">8 m contours</text></g></g>`;
      return {svg,markers};
    }

    step(delta) {
      const count = legs.length+1;
      this.display((this.page+delta+count)%count,this.board);
    }

    display(page,board) {
      this.page=page;
      this.board=board;
      const sheet=this.pages[page] || (this.pages[page]=this.draw(page));
      const layer=document.querySelector('#map-terrain');
      if (!layer) return;
      layer.innerHTML=sheet.svg;
      document.querySelector('#map-sheet').value=String(page);
      if (!board) return;
      const here=document.querySelector('#map-you-are-here');
      const mark=sheet.markers.get(board.id);
      here.style.display=mark ? '' : 'none';
      if (mark) here.setAttribute('transform',mark);
      document.querySelector('#map-pinned-note').classList.toggle('hidden',!!page || !board.note);
    }
  }
  QA.TrailMap=TrailMap;
})(window.QuietAscent);
