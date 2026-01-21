export class UI {
  constructor(sim){
    this.sim = sim;
    this._wire();
    this._refreshSelected();
    requestAnimationFrame(()=>this._poll());
  }

  _wire(){
    document.getElementById('spawn-atom').addEventListener('click', ()=>this.sim.spawnPrefab('H'));
    document.getElementById('spawn-iron').addEventListener('click', ()=>this.sim.spawnPrefab('Fe'));
    document.getElementById('spawn-water').addEventListener('click', ()=>this.sim.spawnPrefab('H2O'));
    document.getElementById('clear').addEventListener('click', ()=>this.sim.clear());
    const g = document.getElementById('gravity');
    const gval = document.getElementById('gval');
    g.addEventListener('input', (e)=>{
      const v = parseFloat(e.target.value);
      gval.innerText = v.toFixed(2);
      this.sim.setGravity(v);
    });
    document.getElementById('ai-discover').addEventListener('click', async ()=>{
      const res = await this.sim.aiDiscover();
      this._logPanel(res.title + '\n' + res.description);
    });
  }

  _poll(){
    // update selection info
    this._refreshSelected();
    requestAnimationFrame(()=>this._poll());
  }

  _refreshSelected(){
    const sel = this.sim.selected;
    const el = document.getElementById('selected-info');
    if(!sel){
      el.innerText = `Entities: ${this.sim.entities.length}`;
    } else {
      el.innerText = `Selected: ${sel.name}\nstate: ${sel.state}\nmass: ${sel.mass}\ntemp: ${Math.round(sel.temperature)}K`;
    }
  }

  _logPanel(text){
    const el = document.getElementById('log');
    el.innerText = text + '\n' + el.innerText;
  }
}