// Simple multi-scale physics sandbox prototype
// Approximations only — priority: interactive, scalable, emergent behaviors
export class Sim {
  constructor(canvas){
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = Math.max(1, window.devicePixelRatio || 1);
    this.entities = [];
    this.running = false;
    this.last = performance.now();
    this.camera = { x:0, y:0, scale:1 }; // scale >1 zoom in
    this.gravity = 9.81;
    this.log = (m)=>{ const el=document.getElementById('log'); el && (el.innerText = m+"\n"+el.innerText); };
    this._resize();
    window.addEventListener('resize', ()=>this._resize());
    this._bindInput();
    // physics params
    this.softContact = true; // enable deformation model
  }

  start(){
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._tick.bind(this));
  }

  stop(){ this.running = false; }

  _resize(){
    this.canvas.width = Math.floor(window.innerWidth * this.dpr);
    this.canvas.height = Math.floor(window.innerHeight * this.dpr);
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
    this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
  }

  _bindInput(){
    let isDown=false, lastPos=null;
    this.canvas.addEventListener('pointerdown', (e)=>{
      isDown=true; lastPos={x:e.clientX,y:e.clientY};
      const ent = this._queryEntityAt(e.clientX,e.clientY);
      if(ent) this.selected = ent;
    });
    this.canvas.addEventListener('pointermove', (e)=>{
      if(isDown && this.selected){
        // drag selected (mechanical assembly)
        this.selected.px = e.clientX;
        this.selected.py = e.clientY;
        this.selected.vx = 0; this.selected.vy = 0;
      }
    });
    this.canvas.addEventListener('pointerup', ()=>{ isDown=false; this.selected=null; });
    // wheel for zoom
    this.canvas.addEventListener('wheel',(e)=>{
      e.preventDefault();
      const prev = this.camera.scale;
      this.camera.scale *= (1 - e.deltaY*0.001);
      this.camera.scale = Math.min(Math.max(this.camera.scale, 0.2), 200);
    }, { passive:false });
  }

  _queryEntityAt(x,y){
    // naive pick
    for(let i=this.entities.length-1;i>=0;i--){
      const e=this.entities[i];
      const r = Math.max(6, e.size || 6);
      if(Math.hypot(e.px - x, e.py - y) <= r) return e;
    }
    return null;
  }

  spawnPrefab(type, x=window.innerWidth/2, y=100){
    if(type === 'H'){
      // hydrogen atom (electron-proton pair simplified)
      const e = {
        id: crypto.randomUUID(),
        kind: 'atom',
        name: 'H',
        mass: 1.0079, // amu
        charge: 0,
        px:x, py:y, vx:0, vy:0,
        size: 6,
        state: 'gas',
        temperature: 300,
        composition: {H:1},
        structural: 0.1,
        density: 0.0899, // kg/m3 scaled heuristically
      };
      this.entities.push(e);
    } else if(type === 'Fe'){
      const e = {
        id: crypto.randomUUID(),
        kind: 'chunk',
        name: 'Fe',
        mass: 55.845 * 10, // scaled
        charge: 0,
        px:x, py:y, vx:0, vy:0,
        size: 18,
        state: 'solid',
        temperature: 293,
        composition: {Fe:1},
        structural: 1.0,
        density: 7874,
      };
      this.entities.push(e);
    } else if(type === 'H2O'){
      const e = {
        id: crypto.randomUUID(),
        kind: 'fluid',
        name: 'H2O',
        mass: 18.015 * 2,
        px:x, py:y, vx:0, vy:0,
        size: 14,
        state: 'liquid',
        temperature: 293,
        composition: {H:2,O:1},
        structural: 0.2,
        density: 1000,
      };
      this.entities.push(e);
    }
    this.log(`Spawned ${type}`);
  }

  clear(){
    this.entities = [];
    this.log('Cleared world');
  }

  // Core tick: integrates simplified multi-scale physics
  _tick(now){
    const dt = Math.min(0.05, (now - this.last)/1000); // clamp dt for stability
    this.last = now;
    this._updatePhysics(dt);
    this._render();
    if(this.running) requestAnimationFrame(this._tick.bind(this));
  }

  _updatePhysics(dt){
    // Pairwise interactions (O(n^2) but ok for a prototype)
    const ents = this.entities;
    const n = ents.length;
    // apply gravity (Newtonian) with a simple relativistic correction factor for very high speeds
    for(let i=0;i<n;i++){
      const a = ents[i];
      // gravitational acceleration downward
      const relFactor = 1/Math.sqrt(1 - Math.min(0.999, ((a.vx*a.vx + a.vy*a.vy)/(3e8*3e8))));
      a.vy += (this.gravity * relFactor) * dt;
      // integrate
      a.px += a.vx * dt * 100; // scale spatial units for playability
      a.py += a.vy * dt * 100;
      // ambient effects
      // temperature diffuses into kinetic energy (simple coupling)
      if(a.temperature > 1){
        const thermalV = Math.sqrt(Math.max(0, a.temperature - 273)/300);
        a.vx += (Math.random()-0.5)*thermalV*dt*10;
        a.vy += (Math.random()-0.5)*thermalV*dt*10;
      }
    }

    // interactions
    for(let i=0;i<n;i++){
      for(let j=i+1;j<n;j++){
        const A = ents[i], B = ents[j];
        const dx = B.px - A.px, dy = B.py - A.py;
        const dist = Math.hypot(dx,dy);
        const minDist = (A.size + B.size);
        if(dist < 0.001) continue;
        // electromagnetic-like short-range repulsion/attraction (approx)
        const qForce = ((A.charge||0)*(B.charge||0)) / (dist*dist + 10); // toy Coulomb
        const fx = qForce * (dx/dist);
        const fy = qForce * (dy/dist);
        A.vx -= fx / (A.mass || 1) * dt;
        A.vy -= fy / (A.mass || 1) * dt;
        B.vx += fx / (B.mass || 1) * dt;
        B.vy += fy / (B.mass || 1) * dt;

        // contact - simple soft-body collision with deformation & fracture heuristic
        if(dist < minDist){
          const overlap = (minDist - dist)/minDist;
          const impulse = overlap * 200; // contact impulse scale
          const nx = dx/dist, ny = dy/dist;
          A.vx -= nx * impulse / (A.mass||1) * dt;
          A.vy -= ny * impulse / (A.mass||1) * dt;
          B.vx += nx * impulse / (B.mass||1) * dt;
          B.vy += ny * impulse / (B.mass||1) * dt;

          // transfer heat due to collision
          const kinetic = 0.5 * ((A.mass||1)*(A.vx*A.vx + A.vy*A.vy) + (B.mass||1)*(B.vx*B.vx + B.vy*B.vy));
          const heat = Math.min(kinetic*0.01, 1e4);
          A.temperature += heat * (B.mass/(A.mass+B.mass));
          B.temperature += heat * (A.mass/(A.mass+B.mass));

          // fracture rule: if stress exceeds structural threshold -> split
          const stress = overlap * impulse;
          if(stress > (A.structural || 0.5) * 100 && (A.size > 6)){
            this._fractureEntity(A);
            j = n; // recompute next outer loops safely
            break;
          }
          if(stress > (B.structural || 0.5) * 100 && (B.size > 6)){
            this._fractureEntity(B);
            j = n;
            break;
          }

          // simple chemical/nuclear reaction checks at close contact
          this._attemptReactions(A,B);
        }
      }
    }

    // remove tiny entities
    this.entities = this.entities.filter(e => e.size > 1);
  }

  _fractureEntity(e){
    // split into two smaller pieces conserving mass/energy (toy model)
    const m = e.mass || 1;
    const half = m/2;
    const s = Math.max(4, e.size*0.6);
    e.mass = half; e.size = s; e.structural *= 0.7;
    const clone = JSON.parse(JSON.stringify(e));
    clone.id = crypto.randomUUID();
    clone.px += (Math.random()-0.5)*10;
    clone.py += (Math.random()-0.5)*10;
    clone.vx = (Math.random()-0.5)*50;
    clone.vy = (Math.random()-0.5)*50;
    this.entities.push(clone);
    this.log(`${e.name} fractured`);
  }

  _attemptReactions(A,B){
    // Chemical fusion: simple heuristic-driven emergent crafting
    // If two hydrogens collide at high temperature -> form H2 or fusion with deuterium/tritium
    const closeVelocity = Math.hypot(A.vx-B.vx, A.vy-B.vy);
    // Example nuclear fusion path (very simplified)
    const isD = (A.composition?.D || B.composition?.D);
    const isT = (A.composition?.T || B.composition?.T);
    const isH = (A.composition?.H || B.composition?.H);
    const highTemp = (A.temperature + B.temperature)/2 > 1e6; // extreme
    if(isD && isT && highTemp && closeVelocity > 1){
      // create plasma / fusion core proto
      const core = {
        id: crypto.randomUUID(),
        kind: 'plasma',
        name: 'DT Plasma',
        mass: (A.mass||1)+(B.mass||1),
        px:(A.px+B.px)/2, py:(A.py+B.py)/2,
        vx:(A.vx+B.vx)/2, vy:(A.vy+B.vy)/2,
        size: Math.max(8, (A.size+B.size)*0.6),
        state: 'plasma',
        temperature: Math.max(A.temperature, B.temperature) + 1e7,
        composition: {D:1,T:1},
        structural: 0.01,
        density: 1e-3,
      };
      // remove parents
      this.entities = this.entities.filter(z => z !== A && z !== B);
      this.entities.push(core);
      this.log('DT Fusion -> Plasma created (prototype)');
    } else {
      // chemical bonding example: H + H -> H2 molecule (emergent)
      if(isH && isH && (A.temperature+B.temperature)/2 < 2000 && closeVelocity < 2){
        // merge into a molecule
        const mol = {
          id: crypto.randomUUID(),
          kind: 'molecule',
          name: 'H2',
          mass: (A.mass||1)+(B.mass||1),
          px:(A.px+B.px)/2, py:(A.py+B.py)/2,
          vx:(A.vx+B.vx)/2, vy:(A.vy+B.vy)/2,
          size: Math.max(6, (A.size+B.size)*0.8),
          state: 'gas',
          temperature: (A.temperature+B.temperature)/2,
          composition: {H:2},
          structural: 0.05,
          density: 0.09,
        };
        this.entities = this.entities.filter(z => z !== A && z !== B);
        this.entities.push(mol);
        this.log('H + H -> H2 (chemical bond)');
      }
    }
  }

  // External controls
  setGravity(g){
    this.gravity = g;
    this.log(`Gravity set to ${g.toFixed(3)} m/s²`);
  }

  // A lightweight visualization
  _render(){
    const ctx = this.ctx;
    const w = this.canvas.width/this.dpr, h = this.canvas.height/this.dpr;
    ctx.fillStyle = '#050608';
    ctx.fillRect(0,0,w,h);

    // world to screen (we use px coordinates already as screen coords)
    // draw entities
    for(const e of this.entities){
      const x = e.px, y = e.py;
      // glow for high temp
      const t = Math.min(1, Math.log10(Math.max(1, e.temperature))/8);
      const color = this._colorForEntity(e, t);
      // draw body
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(x, y, Math.max(2, e.size), 0, Math.PI*2);
      ctx.fill();
      // subtle outline
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.stroke();

      // optional overlays: small label
      ctx.fillStyle = '#cfd6da';
      ctx.font = '10px system-ui';
      ctx.fillText(e.name, x + Math.max(8, e.size)+2, y+3);
    }

    // ground indicator
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(0, h-4, w, 4);
  }

  _colorForEntity(e, t){
    // map state/temperature to color
    if(e.state === 'plasma') return `rgba(${Math.min(255,200 + t*55)},${Math.min(255,50 + t*100)},${Math.max(50, 200 - t*200)},${0.9})`;
    if(e.state === 'fluid') return `rgba(60,140,200,0.9)`;
    if(e.state === 'solid') return `rgba(180,180,190,0.95)`;
    if(e.state === 'atom' || e.kind === 'molecule') return `rgba(${150+Math.floor(t*80)},${150-Math.floor(t*60)},${200-Math.floor(t*80)},0.95)`;
    return `rgba(200,200,200,0.9)`;
  }

  // Very small API to allow UI-driven "AI discovery" hooking
  async aiDiscover(prompt){
    // Minimal local "discovery engine" combined with heuristic invention.
    // This is a prototype: it does not call external LLM by default; instead returns a logical description.
    // If running in an environment with websim.chat you can swap this method to call the model.
    const summary = this._heuristicDiscover();
    this.log('AI Discovery: ' + summary.title);
    return summary;
  }

  _heuristicDiscover(){
    // Inspect current entities and propose emergent creations
    const counts = {};
    for(const e of this.entities){
      for(const k in e.composition || {}){
        counts[k] = (counts[k]||0) + (e.composition[k]||0);
      }
    }
    const keys = Object.keys(counts);
    let title = 'No new discoveries';
    let description = 'Not enough variety or energy.';
    if(keys.includes('D') && keys.includes('T')){
      title = 'Potential DT Fusion Pathway';
      description = 'High-temperature plasma formation from Deuterium and Tritium may enable energy release. Requires magnetic confinement and heat removal. Prototype plasma entity exists in-sim.';
    } else if(keys.includes('H') && counts['H']>3){
      title = 'Hydrogen Molecule Assembly';
      description = 'Hydrogen atoms can bond into H2; heating increases reaction rate, extreme heating may create plasma.';
    } else if(keys.includes('Fe') && keys.includes('C')){
      title = 'Alloy formation plausible';
      description = 'Iron+Carbon under heat/pressure can form steel-like composite with higher structural strength.';
    }
    return { title, description, evidence: counts };
  }
}