# Проєктування (етап V3 — детальне проєктування)

## 1. Математична постановка

Система Ax = b, n ∈ {5, 10, 20}. Для варіанту 11:

* aᵢⱼ = sin(i − j) при i ≠ j;
* aᵢᵢ = Σⱼ≠ᵢ |aᵢⱼ| + d;
* x*ᵢ = 1, b = A·x*, тобто bᵢ — сума i-го рядка.

**Гаусс з вибором головного елемента.** Для k = 1…n:

1. Знайти p = argmax_{i ≥ k} |aᵢₖ|.
2. Якщо |aₚₖ| ≤ tol·max|aᵢⱼ|, матриця вироджена.
3. Переставити рядки k ↔ p.
4. Для i > k: mᵢₖ = aᵢₖ / aₖₖ, Rᵢ ← Rᵢ − mᵢₖ·Rₖ.

Зворотний хід: xᵢ = (bᵢ − Σ_{j>i} aᵢⱼxⱼ) / aᵢᵢ.

**Якобі:** xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j≠i} aᵢⱼ xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ.

**Зейдель:** xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j<i} aᵢⱼ xⱼ⁽ᵏ⁾ − Σ_{j>i} aᵢⱼ xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ.

**Критерій зупинки:** δₖ = ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞ < ε. Обмеження: k ≤ maxIter (≥ 20 000). Якщо δₖ = NaN/∞ або δₖ > 10¹⁰⁰, ітерації вважаються розбіжними.

**Діагональна перевага:** Sᵢ = Σⱼ≠ᵢ |aᵢⱼ|, строга перевага ⇔ |aᵢᵢ| > Sᵢ для всіх i. Коефіцієнт q = maxᵢ Sᵢ / |aᵢᵢ| дорівнює ‖B_J‖∞, де B_J — матриця ітерацій Якобі.

## 2. Блок-схеми

| Метод | Файл |
|---|---|
| Метод Гаусса з вибором головного елемента | ![](img/flow_gauss.png) |
| Метод Якобі | ![](img/flow_jacobi.png) |
| Метод Зейделя | ![](img/flow_seidel.png) |
| Перевірка діагональної переваги | ![](img/flow_dominance.png) |

## 3. Таблиці ідентифікаторів

### 3.1. Змінні методу Гаусса (`js/gauss.js`)

| Ідентифікатор | Тип | Призначення |
|---|---|---|
| `A`, `b` | `number[][]`, `number[]` | матриця і права частина (не змінюються) |
| `n` | `number` | розмір системи |
| `M` | `number[][]` | розширена матриця [A \| b], над якою виконується прямий хід |
| `tol` | `number` | відносний поріг виродженості (1e−12) |
| `scale` | `number` | max \|aᵢⱼ\| — масштаб матриці |
| `threshold` | `number` | tol·scale — абсолютний поріг для головного елемента |
| `k` | `number` | номер поточного стовпця (кроку прямого ходу) |
| `p` | `number` | номер рядка з головним елементом |
| `maxAbs` | `number` | модуль головного елемента |
| `pivot` | `number` | значення головного елемента aₖₖ після перестановки |
| `m` | `number` | множник mᵢₖ = aᵢₖ / aₖₖ |
| `swaps` | `number` | кількість перестановок рядків |
| `x` | `number[]` | розв'язок (зворотний хід) |
| `s` | `number` | накопичувальна сума у зворотному ході |
| `det` | `number` | визначник: (−1)^swaps · Π aᵢᵢ |
| `frames` | `object[] \| null` | кадри анімації (`pivot`, `swap`, `eliminate`, `back`, `singular`) |

### 3.2. Змінні ітераційних методів (`js/iterative.js`)

| Ідентифікатор | Тип | Призначення |
|---|---|---|
| `eps` | `number` | точність ε (за замовчуванням 1e−10) |
| `maxIter` | `number` | максимальна кількість ітерацій (за замовчуванням 20 000) |
| `x0` | `number[] \| null` | початкове наближення (за замовчуванням нульовий вектор) |
| `divergenceLimit` | `number` | поріг розбіжності (1e100) |
| `x` | `number[]` | поточне наближення x⁽ᵏ⁾ |
| `next` | `number[]` | буфер для наступного наближення (обмін без копіювання) |
| `k` | `number` | номер ітерації |
| `delta` | `number` | δₖ = ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞ |
| `status` | `string` | `converged`, `max_iter` або `diverged` |
| `residuals` | `number[]` | історія ‖Ax⁽ᵏ⁾ − b‖₂ для графіка збіжності |
| `deltas` | `number[]` | історія δₖ |
| `iterates` | `number[][]` | збережені наближення для анімації |
| `row`, `s`, `v` | — | рядок A, сума, нове значення xᵢ у проході `sweep` |

### 3.3. Змінні перевірки діагональної переваги (`checkDiagonalDominance`, `js/linalg.js`)

| Ідентифікатор | Тип | Призначення |
|---|---|---|
| `offSum` | `number` | Sᵢ = Σⱼ≠ᵢ \|aᵢⱼ\| |
| `diag` | `number` | \|aᵢᵢ\| |
| `ratio` | `number` | Sᵢ / \|aᵢᵢ\| (∞, якщо aᵢᵢ = 0) |
| `ok` | `boolean` | \|aᵢᵢ\| > Sᵢ для рядка i |
| `strict` | `boolean` | строга перевага в усіх рядках |
| `weak` | `boolean` | нестрога перевага (\|aᵢᵢ\| ≥ Sᵢ) |
| `q` | `number` | max Sᵢ / \|aᵢᵢ\| |
| `violations` | `number[]` | номери рядків, де перевагу порушено |

### 3.4. Функції

| Функція | Файл | Призначення |
|---|---|---|
| `zerosVector(n)`, `cloneMatrix(A)` | linalg.js | створення/копіювання |
| `matVec(A, x)`, `vecSub(a, b)` | linalg.js | A·x, a − b |
| `norm2(v)`, `normInf(v)` | linalg.js | евклідова і максимум-норма |
| `residualNorm(A, x, b)` | linalg.js | ‖Ax − b‖₂ |
| `errorNorm(x, xExact)` | linalg.js | ‖x − x*‖₂ |
| `checkDiagonalDominance(A)` | linalg.js | перевірка переваги, q, порушення |
| `measureTime(fn, minTotalMs, maxRuns)` | benchmark.js | середній час одного запуску (повторні запуски) |
| `createSolver(method, options)` | benchmark.js | фабрика розв'язувачів |
| `runMethod(system, method, options)` | benchmark.js | запуск методу + метрики + обробка помилок |
| `solveAll(system, options)` | benchmark.js | усі три методи для однієї системи |
| `runComparison(sizes, dValues, options)` | benchmark.js | порівняльна таблиця для n = 5, 10, 20 і d = 1; 0,1 |
| `comparisonToCSV(rows)` | benchmark.js | експорт таблиці |
| `parseNumberLine`, `parseSystemText(text)` | fileio.js | розбір текстового/JSON файлу |
| `serializeSystem(system)` | fileio.js | запис системи у текст |
| `drawConvergenceScene`, `drawSolutionScene`, `drawIterationScene` | scenes.js | побудова сцен на Canvas |
| `iterationFrameIndices(total)` | scenes.js | вибір кадрів для анімації ітерацій |

### 3.5. Класи (об'єкти)

| Клас | Файл | Відповідальність |
|---|---|---|
| `LinearSystem` | system.js | дані системи (A, b, x*), валідація, генерація за варіантом (`fromVariant`), перестановка рядків |
| `Solver` (абстрактний) | solver.js | спільний інтерфейс `solve(system)` |
| `GaussSolver` | gauss.js | метод Гаусса з вибором головного елемента, кадри анімації, визначник |
| `IterativeSolver` (абстрактний) | iterative.js | спільний ітераційний цикл (шаблонний метод), критерій зупинки, історія |
| `JacobiSolver`, `SeidelSolver` | iterative.js | формула одного проходу `sweep()` |
| `SingularMatrixError`, `IterativeMethodError` | solver.js | помилки виродженості та нульової діагоналі |
| `ChartRenderer` | charts.js | осі, автомасштаб, лог. шкала, легенда, маркери |
| `MatrixRenderer` | matrix-view.js | таблиця матриці з підсвічуванням головного елемента |
| `AnimationController` | animation.js | відтворення кадрів (play/pause/step/seek/speed) |

## 4. UML

* Діаграма класів: ![](img/uml_class.png)
* Діаграма послідовності (вибір n, d, ε → розв'язання трьома методами → таблиця і графіки; запуск анімації Гаусса): ![](img/uml_sequence.png)
