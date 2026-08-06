import { useState, useCallback } from 'react';

const GEMATRIA: Record<string, number> = {
  'א': 1,  'ב': 2,  'ג': 3,  'ד': 4,  'ה': 5,  'ו': 6,  'ז': 7,  'ח': 8,  'ט': 9,
  'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50,
  'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90,
  'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400,
};

function calcGematria(text: string): number {
  return text.split('').reduce((sum, char) => sum + (GEMATRIA[char] ?? 0), 0);
}

const MAX_LEN = 10;
const VIEW_BOX = `-${MAX_LEN} -${MAX_LEN} ${2 * MAX_LEN} ${2 * MAX_LEN}`;

function generateSunPath(
  number: string,
  rayLen: number,
  radLen: number,
  repeats: number
): string {
  const digits = number.split('').filter(c => /\d/.test(c));
  if (digits.length === 0) return '';

  const totalProportion = radLen + rayLen;
  const actualRadLen = MAX_LEN * radLen / totalProportion;
  const actualRayLen = MAX_LEN * rayLen / totalProportion;

  const rays = digits.map(digit => 0.1 * parseInt(digit) * actualRayLen + actualRadLen);
  const angle = (2 * Math.PI) / (repeats * digits.length);

  let d = '';
  for (let i = 0; i < repeats * digits.length; i++) {
    const hypLen = rays[i % digits.length];
    const currAngle = angle * i;
    const midAngle = angle * (i + 0.5);
    d += `L${Math.cos(currAngle) * hypLen},${Math.sin(currAngle) * hypLen}`;
    d += `L${Math.cos(midAngle) * actualRadLen},${Math.sin(midAngle) * actualRadLen}`;
  }
  d = 'M' + d.slice(1);

  return d;
}

export default function SunTattoo() {
  const [text, setText] = useState('אומץ');
  const [number, setNumber] = useState('137');
  const [rayLen, setRayLen] = useState(9);
  const [radLen, setRadLen] = useState(1);
  const [repeats, setRepeats] = useState(6);

  const handleTextChange = useCallback((val: string) => {
    setText(val);
    const sum = calcGematria(val);
    if (sum > 0) setNumber(String(sum));
  }, []);

  const d = generateSunPath(number, rayLen, radLen, repeats);

  return (
    <div className="columns is-multiline is-variable is-4">

      {/* Controls card */}
      <div className="column is-half">
        <div className="card">
          <header className="card-header">
            <p className="card-header-title">הגדרות</p>
          </header>
          <div className="card-content">
            <form onSubmit={e => e.preventDefault()}>
              <div className="field is-grouped is-grouped-multiline">
                <div className="control">
                  <label className="label" htmlFor="sun-text">גימטריה:</label>
                  <input
                    id="sun-text"
                    className="input"
                    type="text"
                    value={text}
                    onChange={e => handleTextChange(e.target.value)}
                  />
                </div>

                <div className="control">
                  <label className="label" htmlFor="sun-number">מספר:</label>
                  <input
                    id="sun-number"
                    className="input"
                    type="text"
                    value={number}
                    onChange={e => setNumber(e.target.value)}
                  />
                </div>

                <div className="control">
                  <label className="label" htmlFor="sun-rayLen">אורך הקרן:</label>
                  <input
                    id="sun-rayLen"
                    className="input"
                    type="number"
                    step="0.1"
                    min="0"
                    value={rayLen}
                    onChange={e => setRayLen(Number(e.target.value))}
                  />
                </div>

                <div className="control">
                  <label className="label" htmlFor="sun-radLen">אורך הרדיוס:</label>
                  <input
                    id="sun-radLen"
                    className="input"
                    type="number"
                    step="0.1"
                    min="0"
                    value={radLen}
                    onChange={e => setRadLen(Number(e.target.value))}
                  />
                </div>

                <div className="control">
                  <label className="label" htmlFor="sun-repeats">חזרות:</label>
                  <input
                    id="sun-repeats"
                    className="input"
                    type="number"
                    step="1"
                    min="1"
                    value={repeats}
                    onChange={e => setRepeats(Number(e.target.value))}
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Result card */}
      <div className="column is-half">
        <div className="card">
          <header className="card-header">
            <p className="card-header-title">תוצאה</p>
          </header>
          <div className="card-content">
            {d ? (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox={VIEW_BOX}>
                <path
                  style={{ fill: 'none', stroke: '#000000', strokeWidth: '0.06' }}
                  d={`${d}z`}
                />
              </svg>
            ) : (
              <p className="has-text-grey">הכנס מספר או טקסט כדי לראות את השמש.</p>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
