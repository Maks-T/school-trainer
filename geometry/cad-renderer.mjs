const layers = {
  Base: ['#334155', 2.3],
  Given: ['#4338ca', 2],
  Construction: ['#0f766e', 2],
  Proof: ['#0f766e', 2],
  Angles: ['#155e75', 1.8],
  Equalities: ['#0f766e', 2],
  Labels: ['#1e293b', 1],
  Measurements: ['#4338ca', 1],
};
export class GeometryRendererCadBlueprint {
  constructor(cad, host) {
    if (!cad?.CadViewer) throw new Error('Библиотека cad-blueprint не загрузилась.');
    this.cad = cad;
    this.host = host;
  }
  documentFor(scene) {
    const doc = new this.cad.CadDocument({ settings: { coordinateSystem: 'screen' } });
    for (const [name, [color, lineWeight]] of Object.entries(layers))
      doc.layers.create(name, { color, lineWeight });
    const entities = scene.objects.map(({ kind, id, layer, args, style, given }) => {
      const props = { id, layer, ...style };
      if (['Angles', 'Equalities', 'Measurements', 'Construction'].includes(layer)) {
        props.color = given ? '#4338ca' : '#0f766e';
      }
      if (kind === 'text')
        Object.assign(props, { height: style.height ?? 12, anchor: style.anchor ?? 'middle-center' });
      return this.cad[kind](...args, props);
    });
    doc.addSheet('Решение', entities);
    return doc;
  }
  show(scene, task) {
    const doc = this.documentFor(scene);
    if (this.viewer) this.viewer.setDocument(doc);
    else {
      this.viewer = new this.cad.CadViewer(this.host, doc, { background: '#ffffff', fitMargin: 18 });
      this.viewer.on((event) => {
        if (event.type !== 'select') return;
        this.host.querySelector('.g-selected')?.classList.remove('g-selected');
        // CadViewer захватывает указатель при панорамировании. В Chromium
        // pointerup может указывать на контейнер даже при обычном щелчке.
        let hit = event.id && this.host.querySelector('[data-id="' + CSS.escape(event.id) + '"]');
        if (!hit) {
          const matrix = this.host.querySelector('svg').getScreenCTM();
          if (matrix) {
            const p = new DOMPoint(...event.point).matrixTransform(matrix);
            hit = this.host.ownerDocument.elementFromPoint(p.x, p.y)?.closest('[data-id]');
          }
        }
        if (hit && this.host.contains(hit)) hit.classList.add('g-selected');
      });
    }
    this.host.querySelector('svg').setAttribute('aria-label', task.title);
    this.host.querySelector('svg').setAttribute('role', 'img');
  }
}
