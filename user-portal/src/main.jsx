import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/geist';
import { LazyMotion, domAnimation } from 'motion/react';
import App from './App';
import './index.css';
import './portal.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LazyMotion features={domAnimation}>
      <App />
    </LazyMotion>
  </React.StrictMode>
);
