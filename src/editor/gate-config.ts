// Editör parola kapısı: yalnızca parolanın PBKDF2-SHA256 özeti saklanır (parola kendisi depoda yok).
// DİKKAT: Bu bir tarayıcı tarafı kapıdır; statik sitede gerçek erişim denetimi yapamaz, yalnızca rastgele ziyaretçileri durdurur.
export const GATE = { salt: '3b5bcb059e74e3feb90f8ea655fe0181', iterations: 310000, hash: '85642e2a255ac79a72e6f4dbe6110277dbb001e76ca8683c6759e509e53e898a' } as const;
export const AUTH_KEY = 'sv-ed-auth';
