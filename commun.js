// Fonctions partagées par la page et le moteur de recherche (worker)
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9\t\n]+/g,'');
const mots=q=>String(q).trim().split(/\s+/).map(norm).filter(Boolean);
