export function createFounderProfile() {
  const section = document.createElement('section');
  section.className = 'pr-founder';
  section.setAttribute('aria-labelledby', 'pr-founder-title');
  section.innerHTML = `
    <img class="pr-founder-portrait" src="/images/siam-rahman-founder.webp" width="384" height="384"
         loading="lazy" decoding="async" alt="Portrait of Siam Rahman, founder and owner of Pocket Retro">
    <div class="pr-founder-copy">
      <p class="pr-founder-eyebrow">Meet the Founder</p>
      <h2 id="pr-founder-title">Siam Rahman</h2>
      <p class="pr-founder-role">Founder &amp; Owner</p>
      <p class="pr-founder-subtitle">Software Engineer · 5+ years of experience</p>
      <div class="pr-founder-bio">
        <h3>The Person Behind Pocket Retro</h3>
        <p>As a software engineer with over five years of experience, I've always had a passion for technology, entrepreneurship and the nostalgia of classic gaming.</p>
        <p>I created Pocket Retro with a simple mission: to give people of all ages the opportunity to rediscover the gaming systems, memories and experiences that made their childhood special, all in one compact handheld device.</p>
        <p>Pocket Retro is more than a business to me. It's a way of bringing a little piece of our childhood back into our everyday lives.</p>
        <p><strong>Big memories. Small device.</strong></p>
      </div>
    </div>`;
  return section;
}
