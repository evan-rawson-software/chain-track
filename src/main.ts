import './ui/style.css';
import { startApp } from './ui/app';
import { rainbowDefs } from './ui/draw';

// The rainbow connectors' paints, once for the whole page (`rainbowDefs` in draw.ts).
document.body.insertAdjacentHTML('afterbegin', rainbowDefs());
startApp(document.getElementById('app')!);
