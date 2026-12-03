/**
 * @file svg-cards.js
 * @description SVG illustration generator and 3D card flip component for Night City Pro.
 */

const ROLE_SVGS = {
  mafia: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <circle cx="50" cy="40" r="22" fill="#FF007F" opacity="0.2"/>
    <path d="M30 75 L50 45 L70 75 Z" fill="#FF007F"/>
    <circle cx="50" cy="35" r="14" fill="#0A0B10" stroke="#FF007F" stroke-width="3"/>
    <path d="M38 28 Q50 20 62 28" fill="none" stroke="#FF007F" stroke-width="4"/>
  </svg>`,
  godfather: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <polygon points="50,15 85,35 85,75 50,90 15,75 15,35" fill="#16192B" stroke="#FFB800" stroke-width="3"/>
    <circle cx="50" cy="45" r="18" fill="#FFB800" opacity="0.3"/>
    <path d="M35 65 Q50 40 65 65" fill="none" stroke="#FFB800" stroke-width="4"/>
  </svg>`,
  doctor: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <circle cx="50" cy="50" r="30" fill="#00FF66" opacity="0.2"/>
    <rect x="42" y="25" width="16" height="50" fill="#00FF66" rx="4"/>
    <rect x="25" y="42" width="50" height="16" fill="#00FF66" rx="4"/>
  </svg>`,
  detective: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <circle cx="45" cy="45" r="20" fill="none" stroke="#00F0FF" stroke-width="5"/>
    <line x1="60" y1="60" x2="80" y2="80" stroke="#00F0FF" stroke-width="6" stroke-linecap="round"/>
  </svg>`,
  sheriff: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <polygon points="50,10 61,38 92,38 67,56 76,85 50,68 24,85 33,56 8,38 39,38" fill="#FFB800" opacity="0.3" stroke="#FFB800" stroke-width="3"/>
    <circle cx="50" cy="50" r="12" fill="#0A0B10" stroke="#FFB800" stroke-width="3"/>
  </svg>`,
  jester: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <path d="M20 70 Q50 20 80 70 Q50 50 20 70 Z" fill="#FF007F" opacity="0.4"/>
    <circle cx="35" cy="45" r="6" fill="#FFB800"/>
    <circle cx="65" cy="45" r="6" fill="#FFB800"/>
    <path d="M40 65 Q50 75 60 65" fill="none" stroke="#FFB800" stroke-width="3"/>
  </svg>`,
  escort: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <path d="M50 20 C30 20 20 40 35 60 L50 85 L65 60 C80 40 70 20 50 20 Z" fill="#FF007F" opacity="0.3" stroke="#FF007F" stroke-width="3"/>
  </svg>`,
  citizen: `<svg viewBox="0 0 100 100" width="100%" height="100%">
    <circle cx="50" cy="38" r="16" fill="#00F0FF" opacity="0.3"/>
    <path d="M25 80 C25 60 40 55 50 55 C60 55 75 60 75 80 Z" fill="#00F0FF" opacity="0.3"/>
  </svg>`
};

export function createRoleCardHTML(roleKey, roleName, roleDesc) {
  const svgContent = ROLE_SVGS[roleKey] || ROLE_SVGS.citizen;
  return `
    <div class="card-3d-container">
      <div class="card-inner">
        <div class="card-front">
          <div class="cyber-seal">NCP-SECURE</div>
          <h3>TAP TO FLIP</h3>
        </div>
        <div class="card-back">
          <div class="card-svg-wrapper">${svgContent}</div>
          <h3>${roleName}</h3>
          <p>${roleDesc}</p>
        </div>
      </div>
    </div>
  `;
}
