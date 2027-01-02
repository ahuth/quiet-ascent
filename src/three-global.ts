import * as THREE from 'three';

window.THREE = THREE;
Object.assign(window, { QuietAscent: window.QuietAscent ?? {} });
