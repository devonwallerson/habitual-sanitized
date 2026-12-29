import type { ISourceOptions } from "tsparticles-engine"

export const particlesConfig: ISourceOptions = {
  background: {
    color: {
      value: "transparent",
    },
  },
  fpsLimit: 60,
  particles: {
    color: {
      value: "#c026d3",
    },
    links: {
      color: "#c026d3",
      distance: 120,
      enable: true,
      opacity: 0.2,
      width: 1,
    },
    move: {
      direction: "none",
      enable: true,
      outModes: {
        default: "bounce",
      },
      random: true,
      speed: 0.6,
      straight: false,
    },
    number: {
      density: {
        enable: true,
        area: 800,
      },
      value: 70,
    },
    opacity: {
      value: 0.55,
      random: {
        enable: true,
        minimumValue: 0.3,
      },
    },
    shape: {
      type: "circle",
    },
    size: {
      value: { min: 1, max: 3 },
      random: {
        enable: true,
        minimumValue: 1,
      },
    },
  },
  detectRetina: true,
  interactivity: {
    detectsOn: "canvas",
    events: {
      resize: true,
    },
  },
  pauseOnBlur: true,
  pauseOnOutsideViewport: true,
}
