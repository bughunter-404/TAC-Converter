class TACGenerator {
    constructor() {
        this.tempCounter = 1;
        this.code = [];
        this.subexpressionCache = new Map(); // For common subexpression elimination
        this.expressionHistory = []; // Track all expressions for optimization
    }

    newTemp() {
        return `t${this.tempCounter++}`;
    }

    addCode(instruction) {
        this.code.push(instruction);
    }

    // Common Subexpression Elimination - Rule 6
    getOrGenerateSubexpression(expr, operation, operands) {
        const key = `${operation}(${operands.join(',')})`;
        
        // Check if we already computed this subexpression
        if (this.subexpressionCache.has(key)) {
            return this.subexpressionCache.get(key);
        }
        
        // Generate new temporary variable
        const newTemp = this.newTemp();
        
        // Handle unary operators differently
        let instruction;
        if (operation === 'unary_minus') {
            instruction = `${newTemp} = -${operands[0].trim()}`;
        } else if (operation === 'unary_plus') {
            instruction = `${newTemp} = +${operands[0].trim()}`;
        } else if (operation === 'logical_not') {
            instruction = `${newTemp} = !${operands[0].trim()}`;
        } else {
            // Trim all operands to remove spaces from input
            const trimmedOperands = operands.map(op => op.trim());
            instruction = `${newTemp} = ${trimmedOperands.join(` ${operation} `)}`;
        }
        
        this.addCode(instruction);
        
        // Cache the result for future reuse
        this.subexpressionCache.set(key, newTemp);
        this.expressionHistory.push({ expression: key, result: newTemp });
        
        return newTemp;
    }

    // Clear subexpression cache when starting new assignment
    clearSubexpressionCache() {
        this.subexpressionCache.clear();
        this.expressionHistory = [];
    }

    parseRegex(regex) {
        this.code = [];
        this.tempCounter = 1;
        
        regex = regex.trim();
        const result = this.parseExpression(regex);
        
        return { result, code: this.code };
    }

    parseExpression(expr) {
        if (!expr) {
            return 'epsilon';
        }

        if (expr.includes('=')) {
            return this.parseAssignment(expr);
        }

        // Initialize cache for expression-only parsing
        this.clearSubexpressionCache();
        return this.parseRightSide(expr);
    }

    parseRightSide(expr) {
        // Handle union operator
        if (expr.includes('+')) {
            const parts = this.splitUnion(expr);
            if (parts.length > 1) {
                const results = [];
                for (const part of parts) {
                    results.push(this.parseExpression(part));
                }
                
                // Simple union without labels
                let current = results[0];
                for (let i = 1; i < results.length; i++) {
                    const newTemp = this.newTemp();
                    this.addCode(`${newTemp} = ${current} + ${results[i]}`);
                    current = newTemp;
                }
                
                return current;
            }
        }
        
        // Handle concatenation and other operators
        return this.parseTerm(expr);
    }

    parseTerm(term) {
        if (!term) return 'epsilon';

        let result = null;
        let i = 0;
        
        while (i < term.length) {
            const char = term[i];
            
            if (char === '(') {
                const parenEnd = this.findMatchingParen(term, i);
                if (parenEnd !== -1) {
                    const subExpr = term.substring(i + 1, parenEnd);
                    const subResult = this.parseExpression(subExpr);
                    
                    // Treat * as concatenation operator
                    let processedResult = subResult;
                    i = parenEnd + 1;
                    
                    if (result === null) {
                        result = processedResult;
                    } else {
                        const newTemp = this.newTemp();
                        this.addCode(`${newTemp} = ${result} . ${processedResult}`);
                        result = newTemp;
                    }
                    continue;
                }
            } else if (/[a-zA-Z0-9]/.test(char)) {
                const literalTemp = this.newTemp();
                this.addCode(`${literalTemp} = ${char}`);
                
                // Treat * as concatenation operator
                let processedResult = literalTemp;
                i += 1;
                
                if (result === null) {
                    result = processedResult;
                } else {
                    const newTemp = this.newTemp();
                    this.addCode(`${newTemp} = ${result} . ${processedResult}`);
                    result = newTemp;
                }
            } else if (char === '*') {
                // Handle * as multiplication operator
                if (result !== null) {
                    // Look ahead for the next operand
                    let j = i + 1;
                    while (j < term.length && term[j] === ' ') j++; // Skip spaces
                    
                    if (j < term.length) {
                        const nextChar = term[j];
                        if (/[a-zA-Z0-9]/.test(nextChar)) {
                            const nextTemp = this.newTemp();
                            this.addCode(`${nextTemp} = ${nextChar}`);
                            
                            const newTemp = this.newTemp();
                            this.addCode(`${newTemp} = ${result} * ${nextTemp}`);
                            result = newTemp;
                            i = j + 1;
                        } else if (nextChar === '(') {
                            const parenEnd = this.findMatchingParen(term, j);
                            if (parenEnd !== -1) {
                                const subExpr = term.substring(j + 1, parenEnd);
                                const subResult = this.parseExpression(subExpr);
                                
                                const newTemp = this.newTemp();
                                this.addCode(`${newTemp} = ${result} * ${subResult}`);
                                result = newTemp;
                                i = parenEnd + 1;
                            } else {
                                i++;
                            }
                        } else {
                            i++;
                        }
                    } else {
                        i++;
                    }
                } else {
                    i++;
                }
            } else {
                i++; // Skip unrecognized characters
            }
        }
        
        return result || 'epsilon';
    }

    applyKleeneStar(baseResult) {
        const temp = this.newTemp();
        this.addCode(`${temp} = ${baseResult}*`);
        return temp;
    }

    splitUnion(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        
        for (const char of expr) {
            if (char === '+' && parenCount === 0) {
                parts.push(current);
                current = '';
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current) parts.push(current);
        return parts;
    }

    splitMultiplication(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if (char === '*' && parenCount === 0) {
                parts.push(current);
                current = '';
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current) parts.push(current);
        return parts;
    }

    splitAdditionSubtraction(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if ((char === '+' || char === '-') && parenCount === 0) {
                // Don't split on the first character (unary operator)
                if (i > 0) {
                    parts.push({ value: current, operator: null });
                    current = '';
                    // Store the operator for the next part
                    parts.push({ value: '', operator: char });
                } else {
                    current += char;
                }
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current) {
            parts.push({ value: current, operator: null });
        }
        
        // Convert to simpler format for processing
        const result = [];
        let tempValue = '';
        let tempOperator = '+';
        
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (part.operator) {
                tempOperator = part.operator;
            } else if (part.value) {
                result.push({ value: part.value, operator: tempOperator });
                tempOperator = '+';
            }
        }
        
        return result;
    }

    parseAssignment(expr) {
        // Clear subexpression cache for new assignment - Rule 6 optimization
        this.clearSubexpressionCache();
        
        // Find the first = that is not part of == or !=
        let assignmentIndex = -1;
        for (let i = 0; i < expr.length; i++) {
            if (expr[i] === '=') {
                // Check if this is part of == or !=
                if (i > 0 && (expr[i-1] === '=' || expr[i-1] === '!')) {
                    continue; // Skip, this is part of == or !=
                } else if (i < expr.length - 1 && expr[i+1] === '=') {
                    continue; // Skip, this is part of ==
                } else {
                    assignmentIndex = i;
                    break; // Found assignment operator
                }
            }
        }
        
        if (assignmentIndex === -1) {
            // No assignment found, treat as expression
            return this.parseRightSide(expr);
        }
        
        const leftSide = expr.substring(0, assignmentIndex).trim();
        const rightSide = expr.substring(assignmentIndex + 1).trim();
        
        // Parse the right side expression with proper TAC rules
        const rightResult = this.parseRightSide(rightSide);
        
        // Generate final assignment - Rule 5
        this.addCode(`${leftSide} = ${rightResult}`);
        
        return leftSide;
    }

    parseRightSide(expr) {
        // First, handle any parentheses by evaluating them first
        let processedExpr = this.evaluateParentheses(expr);
        
        // Handle unary operators first (highest precedence after parentheses)
        if (processedExpr.startsWith('-')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_minus', [operandResult]);
        }
        
        if (processedExpr.startsWith('+')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_plus', [operandResult]);
        }
        
        if (processedExpr.startsWith('!')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'logical_not', [operandResult]);
        }
        
        // Check if there are any addition/subtraction operators at the top level
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(processedExpr);
        if (additionSubtractionParts.length > 1) {
            // We have addition/subtraction at the top level
            // Parse each operand (which may contain multiplication/division)
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSide(part.value));
            }
            
            // Process addition/subtraction left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Check if there are any multiplication/division operators at the top level
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(processedExpr);
        if (multiplicationParts.length > 1) {
            // We have multiplication/division at the top level
            // Parse each operand (which should not contain addition/subtraction at this level)
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSide(part.value));
            }
            
            // Process multiplication/division left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle single variable or literal
        if (processedExpr.length === 1 && /[a-zA-Z0-9]/.test(processedExpr)) {
            return processedExpr;
        }
        
        return processedExpr;
    }

    // New method to handle explicit TAC generation as requested by user
    parseRightSideExplicit(expr) {
        // First, handle any parentheses by evaluating them first
        let processedExpr = this.evaluateParentheses(expr);
        
        // Handle unary operators first (highest precedence after parentheses)
        if (processedExpr.startsWith('-')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSideExplicit(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_minus', [operandResult]);
        }
        
        if (processedExpr.startsWith('+')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSideExplicit(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_plus', [operandResult]);
        }
        
        if (processedExpr.startsWith('!')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSideExplicit(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'logical_not', [operandResult]);
        }
        
        // Check if there are any multiplication/division operators at the top level
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(processedExpr);
        if (multiplicationParts.length > 1) {
            // We have multiplication/division at the top level
            // Parse each operand (which should not contain addition/subtraction at this level)
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSideExplicit(part.value));
            }
            
            // Process multiplication/division left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Check if there are any addition/subtraction operators at the top level
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(processedExpr);
        if (additionSubtractionParts.length > 1) {
            // We have addition/subtraction at the top level
            // Parse each operand (which may contain multiplication/division)
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSideExplicit(part.value));
            }
            
            // Process addition/subtraction left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle single variable or literal
        if (processedExpr.length === 1 && /[a-zA-Z0-9]/.test(processedExpr)) {
            return processedExpr;
        }
        
        return processedExpr;
    }

    parseRightSideExplicit(expr) {
        // Handle multiplication/division first (higher precedence)
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(expr);
        if (multiplicationParts.length > 1) {
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSideExplicit(part.value));
            }
            
            // Process multiplication/division left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle addition/subtraction (lower precedence)
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(expr);
        if (additionSubtractionParts.length > 1) {
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSideExplicit(part.value));
            }
            
            // Process addition/subtraction left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle single variable or literal
        if (expr.length === 1 && /[a-zA-Z0-9]/.test(expr)) {
            return expr;
        }
        
        return expr;
    }

    evaluateParentheses(expr) {
        // Find the first complete parenthesized expression (from left to right)
        let parenCount = 0;
        let startIdx = -1;
        let endIdx = -1;
        
        for (let i = 0; i < expr.length; i++) {
            if (expr[i] === '(') {
                if (parenCount === 0) {
                    startIdx = i;
                }
                parenCount++;
            } else if (expr[i] === ')') {
                parenCount--;
                if (parenCount === 0 && startIdx !== -1) {
                    endIdx = i;
                    break;
                }
            }
        }
        
        if (startIdx !== -1 && endIdx !== -1) {
            // Extract the inner expression
            const innerExpr = expr.substring(startIdx + 1, endIdx);
            const innerResult = this.parseRightSide(innerExpr);
            
            // Replace the parenthesized expression with its result - NO parentheses in TAC
            const beforeParen = expr.substring(0, startIdx);
            const afterParen = expr.substring(endIdx + 1);
            const newExpr = beforeParen + innerResult + afterParen;
            
            // Continue processing if there are more parentheses
            if (newExpr.includes('(')) {
                return this.evaluateParentheses(newExpr);
            } else {
                return newExpr;
            }
        }
        
        return expr;
    }

    parseRightSideSimple(expr) {
        // Handle multiplication/division first (higher precedence)
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(expr);
        if (multiplicationParts.length > 1) {
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSideSimple(part.value));
            }
            
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle addition/subtraction (lower precedence)
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(expr);
        if (additionSubtractionParts.length > 1) {
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSideSimple(part.value));
            }
            
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        if (expr.length === 1 && /[a-zA-Z0-9]/.test(expr)) {
            return expr;
        }
        
        return expr;
    }

    splitTopLevelAdditionSubtraction(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        let lastOperator = '+';
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            // Check for two-character operators
            if (i < expr.length - 1) {
                const twoChar = expr.substring(i, i + 2);
                if ((twoChar === '&&' || twoChar === '||' || twoChar === '==' || twoChar === '!=' || twoChar === '<=' || twoChar === '>=') && parenCount === 0) {
                    if (current !== '') {
                        parts.push({ value: current, operator: lastOperator });
                        current = '';
                    }
                    lastOperator = twoChar;
                    i++; // Skip next character
                    continue;
                }
            }
            
            // Check for single-character relational and logical operators
            if ((char === '+' || char === '-' || char === '<' || char === '>' || char === '&' || char === '|') && parenCount === 0) {
                if (current !== '') {
                    parts.push({ value: current, operator: lastOperator });
                    current = '';
                }
                lastOperator = char;
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current !== '') {
            parts.push({ value: current, operator: lastOperator });
        }
        
        return parts;
    }

    splitTopLevelAddition(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if (char === '+' && parenCount === 0) {
                parts.push(current);
                current = '';
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current) parts.push(current);
        return parts;
    }

    splitTopLevelMultiplicationDivision(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        let lastOperator = '*';
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            // Check for two-character operators
            if (i < expr.length - 1) {
                const twoChar = expr.substring(i, i + 2);
                if ((twoChar === '&&' || twoChar === '||' || twoChar === '==' || twoChar === '!=' || twoChar === '<=' || twoChar === '>=') && parenCount === 0) {
                    if (current !== '') {
                        parts.push({ value: current, operator: lastOperator });
                        current = '';
                    }
                    lastOperator = twoChar;
                    i++; // Skip next character
                    continue;
                }
            }
            
            if ((char === '*' || char === '/') && parenCount === 0) {
                if (current !== '') {
                    parts.push({ value: current, operator: lastOperator });
                    current = '';
                }
                lastOperator = char;
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current !== '') {
            parts.push({ value: current, operator: lastOperator });
        }
        
        return parts;
    }

    splitTopLevelMultiplication(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if (char === '*' && parenCount === 0) {
                parts.push(current);
                current = '';
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current) parts.push(current);
        return parts;
    }

    hasTopLevelMultiplication(expr) {
        let parenCount = 0;
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            if (char === '(') parenCount++;
            else if (char === ')') parenCount--;
            else if (char === '*' && parenCount === 0) {
                return true;
            }
        }
        return false;
    }

    findMatchingParen(str, start) {
        let parenCount = 1;
        for (let i = start + 1; i < str.length; i++) {
            if (str[i] === '(') parenCount++;
            else if (str[i] === ')') parenCount--;
            if (parenCount === 0) return i;
        }
        return -1;
    }
}

// Export for use in browser
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TACGenerator;
}
