import React from 'react';
import PlanetSelector from './PlanetSelector';
import ControlPanel from './ControlPanel';
import { useSimulationStore } from '../../store/useSimulationStore';
import InfoPanel from './InfoPanel';

const Overlay: React.FC = () => {
  const inDemo = useSimulationStore(state => !!state.demo);
  return (
    <div className="w-full h-full flex flex-col justify-between p-6">
      <div className="flex min-h-0 justify-between items-start mb-2">
        <div className="flex flex-col gap-2 pointer-events-auto">
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
            Solar System
          </h1>
          <p className="text-white/60 text-sm font-medium">Interactive 3D Simulator</p>
        </div>
        
        <div className="pointer-events-auto max-h-full overflow-y-auto overflow-x-hidden rounded-2xl [scrollbar-width:thin]">
           <InfoPanel />
        </div>
      </div>
      
      <div className="flex shrink-0 justify-between items-end gap-6 pointer-events-auto">
        <div className="flex-1 max-w-4xl">
          <PlanetSelector />
        </div>
        
        {!inDemo && <div className="w-80">
          <ControlPanel />
        </div>}
      </div>
    </div>
  );
};

export default Overlay;
