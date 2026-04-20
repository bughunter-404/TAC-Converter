# Regex to Three Address Code (TAC) Converter

A web application that converts regular expressions to Three Address Code (TAC) using compiler design principles based on the Dragon Book (Compilers: Principles, Techniques, and Tools by Aho, Lam, Sethi, Ullman).

## Features

- **Frontend**: Clean, academic-style single-page interface
- **Backend**: JavaScript implementation of regex parsing and TAC generation
- **Compiler Design**: Follows standard algorithms for regex-to-TAC conversion
- **Interactive**: Real-time conversion with example patterns
- **Educational**: Shows step-by-step TAC generation process

## Supported Regex Operations

- **Literals**: `a`, `b`, `1`, `2`, etc.
- **Concatenation**: `ab` (implicit concatenation)
- **Union**: `a|b` (alternation)
- **Kleene Star**: `a*` (zero or more repetitions)
- **Parentheses**: `(a|b)*` (grouping)

## File Structure

```
regex_to_tac/
|-- index.html          # Main web interface
|-- regex_parser.js     # JavaScript TAC generator
|-- server.py           # Simple Python HTTP server
|-- regex.l             # Lex file (for traditional compilation)
|-- regex.y             # Yacc file (for traditional compilation)
|-- regex_parser.py     # Python implementation
|-- README.md           # This file
```

## Running the Application

### Method 1: Direct Browser Access (Simplest)

1. Open `index.html` directly in your web browser
2. The application works entirely in the browser using JavaScript

### Method 2: Local Server

1. **Using Python** (if Python is available):
   ```bash
   python server.py 8000
   ```
   Then open `http://localhost:8000` in your browser

2. **Using Node.js** (if Node.js is available):
   ```bash
   npx http-server
   ```

3. **Using any HTTP server**:
   ```bash
   # Start any HTTP server in this directory
   # Then access the application via http://localhost:port
   ```

## Traditional Lex/Yacc Compilation

If you have Lex/Flex and Yacc/Bison installed:

```bash
# Generate scanner and parser
flex regex.l
yacc -d regex.y

# Compile the generated C code
gcc y.tab.c lex.yy.c -o regex_tac

# Run the compiled program
./regex_tac
```

## Example Usage

### Input Examples

1. **Simple concatenation**: `ab`
   ```
   t1 = 'a'
   t2 = 'b'
   t3 = t1 . t2
   Result: t3
   ```

2. **Union operation**: `a|b`
   ```
   t1 = 'a'
   t2 = 'b'
   L1: t1 = 1
   goto L2
   L1: t1 = 0
   t3 = t1 | t2
   L2: t4 = t3
   Result: t4
   ```

3. **Kleene star**: `a*`
   ```
   t1 = 'a'
   L1: t2 = epsilon
   goto L2
   L1: t2 = t1*
   L2: t2 = t2
   Result: t2
   ```

4. **Complex expression**: `(a|b)*`
   ```
   t1 = 'a'
   t2 = 'b'
   L1: t1 = 1
   goto L2
   L1: t1 = 0
   t3 = t1 | t2
   L2: t4 = t3
   L3: t5 = epsilon
   goto L4
   L3: t5 = t4*
   L4: t5 = t5
   Result: t5
   ```

## TAC Generation Algorithm

The application follows these compiler design principles:

1. **Lexical Analysis**: Tokenizes regex into literals, operators, and parentheses
2. **Syntax Analysis**: Parses tokens using grammar rules
3. **Semantic Analysis**: Generates TAC during parsing
4. **Three Address Code Format**:
   - Temporary variables: `t1, t2, t3, ...`
   - Labels: `L1, L2, L3, ...`
   - Operations: `.` (concatenation), `|` (union), `*` (Kleene star)
   - Control flow: `goto`, conditional jumps

## Technical Implementation

### Frontend
- HTML5 semantic structure
- CSS3 with modern gradients and animations
- Vanilla JavaScript (no external dependencies)
- Responsive design for mobile and desktop

### Backend Logic
- Recursive descent parsing
- TAC generation following Dragon Book algorithms
- Proper handling of operator precedence
- Memory-efficient temporary variable allocation

### Compiler Design Compliance
- Follows standard regex grammar
- Implements proper syntax tree construction
- Generates correct three-address instructions
- Handles edge cases and error conditions

## Educational Value

This tool demonstrates:
- How regular expressions are processed in compilers
- Three-address code generation techniques
- The relationship between regex and finite automata
- Compiler design principles in practice

## Browser Compatibility

- Chrome 60+
- Firefox 55+
- Safari 12+
- Edge 79+

## License

This project is provided for educational purposes. Feel free to use and modify according to your needs.
