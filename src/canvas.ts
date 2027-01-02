// Some browsers decline new contexts under memory pressure.
window.QuietAscent.canvas2D = (canvas, options) => {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('Could not create a 2D drawing context');
  return context;
};
