// Bis zum Knie unverändert, darüber weich in die Grenze ±1
export function limitSoftly(value, knee = 0.95) {
    const size = Math.abs(value);
    if (size <= knee) return value;
    return Math.sign(value) * (knee + (1 - knee) * Math.tanh((size - knee) / (1 - knee)));
}
