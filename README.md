# 🪐 3D Solar System Simulator

A visually striking, physically grounded, production-quality 3D Solar System simulator running directly in your browser. This application combines accurate astronomical simulation logic with premium aesthetics, offering an immersive web-based cosmic environment.


![](/public/demo.png)

## ✨ Features

- **Realistic Orbital Motion**: Calculates and visualizes planetary orbits with scaled fidelity.
- **High-Fidelity Rendering**: Showcases planets using multiple texture maps (color, normal, roughness) and custom shaders for atmospheric effects.
- **Advanced Sun Effects**: Incorporates dynamic shader-based visual enhancements for the Sun, including animated solar dynamics and corona effects.
- **Cinematic Post-Processing**: Includes bloom and anti-aliasing via `@react-three/postprocessing` for a polished visual experience.
- **Interactive Controls**: Fluidly navigate the solar system with intuitive camera handling, orbit tracking, and a comprehensive informational UI.
- **Modern UI & Animations**: Smooth interactions with framer-motion and modern UI designed with Tailwind CSS.

## Observing astronomical phenomena

Select a body in the scene or the bottom selector, then open a demo in its information panel.

![Simulator views of Io casting a shadow on Jupiter, meteors over Earth, and a polar aurora](docs/phenomena.jpg)

| Select | Choose | What to watch |
| --- | --- | --- |
| Jupiter | **Watch Io’s shadow** | The camera approaches Jupiter before Io crosses the sunlit disk. Follow the moon and its shadow across the cloud tops. Each visible surface point is shaded using the current positions of Io and the Sun. |
| Earth | **Meteor shower** | Short, staggered streaks skim the night-side atmosphere. Drag around the limb to see the curvature of the tracks and how Earth hides those on its far side. |
| Earth | **Gravitational wave** | Compare the moving ring of test particles with the fixed reference circle. The two perpendicular axes alternately stretch and squeeze. **Slow motion** runs at quarter speed. The strain is exaggerated for visibility. |
| Sun or Earth | **Solar storm & aurora** | Watch an arc expand from the solar limb. After seven seconds of demo time, the camera moves to Earth, where the polar curtains brighten and spread toward lower latitudes. |

Use **Pause demo** to freeze the event and drag to orbit the target once the camera arrives. **Resume demo** continues playback. **Exit demo** restores the original body, date, speed and playback state. Selecting another body also exits the demo.

These are illustrative sequences. Body sizes, orbital distances, meteor lengths, and the travel time from solar eruption to auroral response use display scales. The simulator’s date is not an eclipse or space-weather forecast.

## Exploring gravity wells

Click **Gravity** in the controls to reveal the solar-system grid. Select **Earth** with Gravity on to frame Earth and the Moon together on a finer local grid. Pause the simulation and drag toward a side view to compare the deep terrestrial well with the shallower lunar well. **Well depth** adjusts the vertical exaggeration. Other planet selections show the solar-system grid again.

## 🛠️ Technology Stack

- **Core Framework**: React 18, TypeScript, Vite
- **3D Engine**: Three.js, React Three Fiber (`@react-three/fiber`), React Three Drei (`@react-three/drei`)
- **Post-Processing**: React Three Postprocessing (`@react-three/postprocessing`)
- **State Management**: Zustand
- **Styling & Animation**: Tailwind CSS, Framer Motion, Lucide React (Icons)

## 🚀 Getting Started

### Prerequisites

Ensure you have [Node.js](https://nodejs.org/) (v16 or higher recommended) installed on your machine.

### Installation

1. Install the necessary dependencies:

```bash
npm install
```

### Running Locally

Start the Vite development server:

```bash
npm run dev
```

The application will be available at `http://localhost:5173` (or the port specified in your terminal).

### Building for Production

Create a production-ready bundle:

```bash
npm run build
```

This runs TypeScript type checking (`tsc`) and then uses Vite to generate the optimized static site into the `dist` directory. You can preview the production build using:

```bash
npm run preview
```

## 🏗️ Project Architecture

The project follows a clean, modular structure:

- `src/components/scene/`: Contains all 3D scene elements, including planetary meshes, cameras, lights, environment maps, and custom shaders.
- `src/components/ui/`: Standard 2D React DOM components for overlays, menus, planet selectors, and information panels, placed over the 3D canvas.
- `src/store/`: Centralized state management utilizing Zustand for handling global simulator states like simulation speed and currently selected targets.
- `src/utils/`: Dedicated utilities for mathematics, astronomical data, type definitions, and realistic or stylized space scaling.

## 🌐 Deploy to GitHub Pages

This repository is configured for automatic deployment with GitHub Actions.

### One-time setup

1. Push this project to the `main` branch of your repository.
2. In GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Source: GitHub Actions**.

### Deployment behavior

- Workflow file: `.github/workflows/deploy-pages.yml`
- Trigger: push to `main` or `master`
- Output: Vite build from `dist/`
- Site URL: `https://neozhu.github.io/3d-solar-system-simulator/`

### Notes

- Vite `base` is set for this repository path during build.
- Local development remains unchanged (`npm run dev`).

## 🤝 Acknowledgments

- Built with modern 3D web technologies to provide an engaging educational and interactive sandbox.
