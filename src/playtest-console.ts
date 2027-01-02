// Optional console for the paused playtest harness. Only registered commands can run.
window.QuietAscent.initPlaytestConsole = function (api) {
  const panel = document.createElement('section');
  panel.id = 'playtest-console';
  panel.innerHTML = `
    <button type="button" aria-controls="pt-body">Hide console (~)</button>
    <div id="pt-body">
      <div role="log" tabindex="0"></div>
      <form><span>&gt;</span><input aria-label="Playtest command" autocomplete="off" spellcheck="false">
        <button>Execute</button></form>
    </div>`;
  document.body.append(panel);
  const [toggle, body, log, form, field] = ['button', '#pt-body', '[role=log]', 'form', 'input']
    .map(selector => panel.querySelector(selector)) as any[];

  function show(open) {
    body.hidden = !open;
    toggle.textContent = open ? 'Hide console (~)' : 'Show console (~)';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) field.focus();
  }
  toggle.onclick = () => show(body.hidden);

  function print(text, kind = '') {
    const line = document.createElement('pre');
    line.className = kind;
    line.textContent = text;
    log.append(line);
    if (log.childElementCount > 200) log.firstChild.remove();
    log.scrollTop = line.offsetHeight > log.clientHeight ? log.scrollHeight - line.offsetHeight : log.scrollHeight;
  }

  const topics = {
    controls: 'moveX: left -1 / right 1, moveZ: forward -1 / back 1 (camera relative).\nlookX / lookY: -1 to 1, lookDeltaX / lookDeltaY: radians on first tick.\nButtons (true/false): jump crouch interact respawn cancel help mute. preserveEdges keeps buttons held.',
    events: 'stopOn names: jumped airborne landed clamberStarted clambered campsiteReached respawnStarted respawned modalOpened modalClosed interactPromptShown stopped',
    tips: 'Hold jump for 15–20 ticks. Crouch while running to slide, then jump for a long jump. Move toward a ledge to clamber. Use stepping stones to avoid river resets.',
  };
  const commands = new Map([
    ['observe', ['Inspect player, camera and surroundings', 'observe {"nearbyRadius":18}', api.observe]],
    ['step', ['Apply input for 1–3600 ticks (default 1)', 'step {"moveZ":-1} 30', api.step]],
    ['stepUntil', ['Hold input until an event or tick limit', 'stepUntil {"moveZ":-1,"jump":true} {"stopOn":["landed","clambered"],"maxTicks":180}', api.stepUntil]],
    ['stepSequence', ['Run consecutive input segments', 'stepSequence [{"input":{"moveZ":-1},"ticks":25},{"input":{"jump":true},"ticks":18}]', api.stepSequence]],
    ['scanTerrain', ['Map nearby terrain, forward at top in camera frame', 'scanTerrain {"radius":4,"step":1,"frame":"camera"}', api.scanTerrain]],
    ['setCamera', ['Set yaw and pitch in radians', 'setCamera 1.57 0.2', api.setCamera]],
    ['reset', ['Return to campsite by index (default 0)', 'reset 0', api.reset]],
    ['getDiagnostics', ['Inspect physics and world data', 'getDiagnostics', api.getDiagnostics]],
    ['help', ['List commands or explain one', 'help step', help]],
    ['clear', ['Clear scrollback', 'clear', () => log.replaceChildren()]],
    ['hide', ['Hide the console', 'hide', () => show(false)]],
  ]);

  function help(topic) {
    if (!topic) return Array.from(commands, ([name, [desc]]) => name.padEnd(16) + desc).join('\n') +
      '\nMore: help controls | help events | help tips | help examples';
    if (topic === 'examples') return Array.from(commands.values(), entry => entry[1]).join('\n');
    if (Object.hasOwn(topics, topic)) return topics[topic];
    const entry = commands.get(topic);
    return entry ? entry[0] + '\nExample: ' + entry[1] : 'Unknown topic. Type help.';
  }

  // The only two-argument forms start with a flat controller object or a number.
  function parse(name, raw) {
    if (name === 'help') return [raw];
    if (name === 'setCamera') {
      const pair = raw.split(/\s+/).map(Number);
      if (pair.length !== 2 || !pair.every(Number.isFinite)) throw Error('Expected yaw and pitch');
      return pair;
    }
    if (name === 'reset') {
      const index = Number(raw);
      if (!Number.isSafeInteger(index) || index < 0) throw Error('Expected a campsite index');
      return [index];
    }
    const object = v => v && typeof v === 'object' && !Array.isArray(v);
    const ticks = n => Number.isInteger(n) && n > 0 && n <= 3600;
    if (name === 'step' || name === 'stepUntil') {
      const match = raw.match(/^(\{[^{}]*\})(?:\s+(.+))?$/);
      if (!match) throw Error('Expected a controller object');
      const input = JSON.parse(match[1]);
      if (!match[2]) return [input];
      const arg = JSON.parse(match[2]);
      if (name === 'step' ? !ticks(arg) : !object(arg)) throw Error('Invalid second argument');
      return [input, arg];
    }
    if (name === 'stepSequence') {
      const list = JSON.parse(raw);
      if (!Array.isArray(list) || !list.length || !list.every(s => object(s) && object(s.input) && ticks(s.ticks))) {
        throw Error('Expected segments with input and ticks');
      }
      return [list];
    }
    if (!raw) return [];
    const options = JSON.parse(raw);
    if (!['observe', 'scanTerrain'].includes(name) || !object(options)) throw Error('Unexpected argument');
    return [options];
  }

  function format(result) {
    if (typeof result === 'string') return result;
    if (result.ascii) return result.ascii + '\n' + JSON.stringify(result.legend);
    if (!result.state) return JSON.stringify(result, null, 2);
    const { tick, player, camera, camp, ui } = result.state;
    return [
      'Tick ' + tick + ' (+' + result.ticksAdvanced + ') ' + (result.stoppedReason || ''),
      'Position ' + player.pos + ' | speed ' + player.speed + ' | ' + (player.grounded ? player.surface : 'airborne'),
      'Yaw ' + camera.yaw + ' | pitch ' + camera.pitch + ' | ' + camp.currentName,
      ui.interactPrompt || ui.modal,
      result.events.length ? JSON.stringify(result.events) : '',
    ].filter(Boolean).join('\n');
  }

  const history = [];
  let cursor = 0;
  form.onsubmit = event => {
    event.preventDefault();
    const line = field.value.trim();
    if (!line) return;
    history.push(line);
    cursor = history.length;
    field.value = '';
    field.focus();
    print('> ' + line, 'command');
    const name = line.split(/\s+/)[0];
    const entry = commands.get(name);
    if (!entry) return print('Unknown command. Type help.', 'error');
    try {
      const result = entry[2].apply(api, parse(name, line.slice(name.length).trim()));
      if (result !== undefined) print(format(result));
    } catch (error) {
      print(error.message + '\nExample: ' + entry[1], 'error');
    }
  };

  window.addEventListener('keydown', event => {
    if (event.key === '`' || event.key === '~') {
      event.preventDefault();
      if (!event.repeat) show(body.hidden);
    }
  }, true);
  panel.onkeydown = event => {
    event.stopPropagation();
    if (event.target !== field || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    cursor = Math.max(0, Math.min(history.length, cursor + (event.key === 'ArrowUp' ? -1 : 1)));
    field.value = history[cursor] || '';
  };
  show(true);
  print('Quiet Ascent — Playtest Console  •  Paused, 60 ticks/sec\nType help for commands or help step for an example. Only stepping advances time.');
};
export {};
