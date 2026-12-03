/**
 * @file narrator.js
 * @description Speech synthesis narrator for Night City Pro.
 * Features 3 distinct tones (serious, funny, horror) with multiple variant scripts per event.
 */

const SCRIPTS = {
  nightFall: {
    serious: [
      "Darkness descends upon Night City. The corporate hounds prowl the neon alleys.",
      "Night has fallen. Secure your doors. The shadows conceal lethal intent.",
      "The sun sets on sector 9. Secrets remain hidden in the obsidian night."
    ],
    funny: [
      "Night falls! Time for everyone to put on their spooky glasses and sneak around.",
      "The neon lights flicker out. Someone left the coffee maker on again in District 4.",
      "It's dark. If you bump into a wall, that's just bad architecture."
    ],
    horror: [
      "The abyss swallows the city. Cold blood drips upon the wet asphalt.",
      "The entities of the dark awaken. Hear the silent screams echo through the grid.",
      "Total darkness. Something monstrous is breathing right behind your neck."
    ]
  },
  morning: {
    serious: [
      "Dawn breaks through the smog. The casualty report is ready.",
      "Morning arrives in Night City. Not everyone survived the night.",
      "The cyber-dawn illuminates another grim reality. Let us review the fallen."
    ],
    funny: [
      "Rise and shine, meatbags! Another glorious day of pointing fingers.",
      "Morning! Grab your synthetic coffee and check who didn't wake up.",
      "The sun's up! Time to stretch, yawn, and accuse your best friend."
    ],
    horror: [
      "The morning sun bleeds red across the corpse-strewn streets.",
      "A ghastly dawn reveals what the shadows devoured.",
      "The corpses whisper in the morning frost. Look upon your dead."
    ]
  },
  vote: {
    serious: [
      "The trial begins. Cast your vote and seal their fate.",
      "Deliberation is over. Point your finger at the syndicate.",
      "Justice or wrongful execution? Make your choice."
    ],
    funny: [
      "Time to throw someone under the hover-bus! Who’s looking suspicious?",
      "Point fingers now or forever hold your pixelated peace.",
      "Eenie meenie miney mo, time to exile Bob."
    ],
    horror: [
      "The gallows await. Choose whose blood satisfies the crowd.",
      "The executioner sharpens his blade. Vote, or be consumed.",
      "A life for a life. Point into the abyss."
    ]
  }
};

class Narrator {
  constructor() {
    this.tone = 'serious'; // 'serious', 'funny', 'horror'
    this.enabled = true;
    this.synth = window.speechSynthesis;
  }

  setTone(tone) {
    if (['serious', 'funny', 'horror'].includes(tone)) {
      this.tone = tone;
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!this.enabled && this.synth) {
      this.synth.cancel();
    }
  }

  speak(eventType) {
    if (!this.enabled || !this.synth) return;

    const variants = SCRIPTS[eventType]?.[this.tone] || SCRIPTS[eventType]?.['serious'];
    if (!variants || variants.length === 0) return;

    const text = variants[Math.floor(Math.random() * variants.length)];
    
    // Cancel previous utterances
    this.synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = this.tone === 'horror' ? 0.85 : this.tone === 'funny' ? 1.1 : 0.95;
    utterance.pitch = this.tone === 'horror' ? 0.6 : this.tone === 'funny' ? 1.3 : 0.9;
    utterance.volume = 0.9;

    this.synth.speak(utterance);
  }
}

export const narrator = new Narrator();
