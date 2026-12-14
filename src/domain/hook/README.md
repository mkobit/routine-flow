# Domain hooks, predicates, and formulas

Contracts for lifecycle hooks, synchronous transition predicates, and the non-Turing-complete formula tokenizer, parser, static type checker, and evaluator.

## Interface

- [hook-reference.ts:HookNameSchema](hook-reference.ts), [hook-reference.ts:HookName](hook-reference.ts), [hook-reference.ts:HookEvent](hook-reference.ts), [hook-reference.ts:HookReferenceSchema](hook-reference.ts), [hook-reference.ts:HookReference](hook-reference.ts): Branded hook identifier, lifecycle event union (`'onEnter' | 'onComplete' | 'onSkip' | 'onExit'`), and embeddable `{ name, params }` reference.
- [hook.ts:HookContext](hook.ts), [hook.ts:Hook](hook.ts), [hook.ts:HookRegistry](hook.ts), [hook.ts:HookInvocationOutcome](hook.ts): Async hook signature `(context: HookContext) => Promise<readonly FileMutation[]>`, registry interface, and `'applied' | 'invocationFailed'` outcome union.
- [predicate.ts:PredicateNameSchema](predicate.ts), [predicate.ts:PredicateName](predicate.ts), [predicate.ts:PredicateContext](predicate.ts), [predicate.ts:Predicate](predicate.ts), [predicate.ts:PredicateRegistry](predicate.ts): Branded predicate name, synchronous context (`fromPhaseId`, `visitCounts`, optional `trackerFrontmatter`), and boolean predicate signature.
- [formula/tokenizer.ts:tokenize](formula/tokenizer.ts), [formula/tokenizer.ts:Token](formula/tokenizer.ts), [formula/tokenizer.ts:TokenizeResult](formula/tokenizer.ts), [formula/tokenizer.ts:Keyword](formula/tokenizer.ts), [formula/tokenizer.ts:ComparisonOperator](formula/tokenizer.ts): Lexer for formula expressions.
- [formula/parser.ts:parseFormula](formula/parser.ts), [formula/parser.ts:FormulaExpression](formula/parser.ts), [formula/parser.ts:FormulaParseResult](formula/parser.ts): Recursive-descent parser producing AST nodes (`number`, `string`, `boolean`, `fromPhaseId`, `visitCount`, `trackerProperty`, `comparison`, `and`, `or`, `not`, `if`).
- [formula/evaluator.ts:compileFormula](formula/evaluator.ts), [formula/evaluator.ts:CompiledFormula](formula/evaluator.ts), [formula/evaluator.ts:FormulaValueType](formula/evaluator.ts), [formula/evaluator.ts:FormulaValue](formula/evaluator.ts): Static type checker and compiler returning `{ ok: true, predicate } | { ok: false, error }`.

## Invariants

- [hook-reference.ts:HookReferenceSchema](hook-reference.ts) has zero imports from [hook.ts](hook.ts) or [../session/session.ts](../session/session.ts) so phases can reference hooks without cyclic dependencies.
- [predicate.ts:Predicate](predicate.ts) must be pure, synchronous, and side-effect-free; [hook.ts:HookRegistry](hook.ts) and [predicate.ts:PredicateRegistry](predicate.ts) resolve by name without evaluating strings from settings or frontmatter.
- [formula/parser.ts:parseFormula](formula/parser.ts) allows only `fromPhaseId`, `visitCounts.<phaseId>`, and `tracker.<property>` references and rejects prototype-chain property names (`constructor`, `__proto__`, `prototype`, `hasOwnProperty`, etc.).
- [formula/evaluator.ts:compileFormula](formula/evaluator.ts) fails closed on any parse or type error (never throws), rejects boolean comparisons and mismatched operand/branch types, requires the top-level expression to infer as `'boolean'`, and treats missing `tracker.*` properties as `0` and missing `visitCounts.*` entries as `0` at runtime.

## Side Effects

- None; [hook.ts:Hook](hook.ts) returns `FileMutation` intents rather than mutating the vault directly, and [formula/evaluator.ts:compileFormula](formula/evaluator.ts) is pure.
