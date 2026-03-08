import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

public class WordScrambleGame {

    // List of words
    private static final String[] WORD_LIST = {
        "python", "developer", "programming", "algorithm", "function",
        "variable", "debugging", "compiler", "codechef", "machine",
        "bitcoin", "operation", "terminal", "keyboard", "internet",
        "firewall", "database", "protocol", "frontend", "backend",
        "software", "hardware", "scramble", "network", "security",
        "encryption", "framework", "microservice", "container", "analytics",
        "automation", "pipeline", "monitoring", "cloud", "virtual",
        "bandwidth", "latency", "syntax", "runtime", "binary"
    };

    public static String scrambleWord(String word) {
        /** Scramble the letters of a word randomly */
        List<Character> characters = new ArrayList<>();
        for (char c : word.toCharArray()) {
            characters.add(c);
        }
        Collections.shuffle(characters);
        StringBuilder scrambled = new StringBuilder();
        for (char c : characters) {
            scrambled.append(c);
        }
        return scrambled.toString();
    }

    public static String getRandomWord(Random random) {
        return WORD_LIST[random.nextInt(WORD_LIST.length)];
    }

    public static void playGame() {
        Scanner scanner = new Scanner(System.in);
        Random random = new Random();
        
        while (true) {  // Keep playing until user decides to exit
            String originalWord = WORD_LIST[random.nextInt(WORD_LIST.length)];
            String scrambled = scrambleWord(originalWord);

            System.out.println("\nWelcome to the Word Scramble Game!");
            System.out.println("Scrambled word: " + scrambled);

            int attempts = 3;

            while (attempts > 0) {
                System.out.print("Guess the word (or type 'exit' to quit): ");
                String guess = scanner.nextLine().toLowerCase();

                if (guess.equals("exit")) {
                    System.out.println("Thanks for playing! Goodbye!");
                    return;  // Exit the game completely
                }

                if (guess.equals(originalWord)) {
                    System.out.println("Correct! You guessed it!\n");
                    break;  // Move to the next word
                } else {
                    attempts--;
                    System.out.println("Wrong guess. Attempts left: " + attempts);
                }
            }

            System.out.println("The correct word was: " + originalWord + "\n");

            // Ask the player if they want to play again
            System.out.print("Do you want to play again? (yes/no): ");
            String playAgain = scanner.nextLine().trim().toLowerCase();
            if (!playAgain.equals("yes")) {
                System.out.println("Thanks for playing! Goodbye!");
                break;  // Exit the outer loop and end the game
            }
        }
    }

    public static void main(String[] args) {
        playGame();
    }
}

class GuessMeServer {

    private static final int PORT = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
    private static final int MAX_ATTEMPTS = 3;
    private static final Random RANDOM = new Random();
    private static final Map<String, GameSession> SESSIONS = new ConcurrentHashMap<>();

    private static class GameSession {
        final String answer;
        int attemptsLeft;

        GameSession(String answer, int attemptsLeft) {
            this.answer = answer;
            this.attemptsLeft = attemptsLeft;
        }
    }

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/api/round", new RoundHandler());
        server.createContext("/api/guess", new GuessHandler());
        server.setExecutor(null);
        server.start();
        System.out.println("Guess Me API running at http://localhost:" + PORT);
    }

    private static class RoundHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
                return;
            }

            String answer = WordScrambleGame.getRandomWord(RANDOM).toLowerCase();
            String scrambled = WordScrambleGame.scrambleWord(answer);
            String roundId = UUID.randomUUID().toString();
            SESSIONS.put(roundId, new GameSession(answer, MAX_ATTEMPTS));

            String payload = "{"
                + "\"roundId\":\"" + escapeJson(roundId) + "\","
                + "\"scrambled\":\"" + escapeJson(scrambled) + "\","
                + "\"attemptsLeft\":" + MAX_ATTEMPTS
                + "}";

            sendJson(exchange, 200, payload);
        }
    }

    private static class GuessHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                addCorsHeaders(exchange);
                exchange.sendResponseHeaders(204, -1);
                exchange.close();
                return;
            }

            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
                return;
            }

            String body = readBody(exchange.getRequestBody());
            String roundId = extractJsonValue(body, "roundId");
            String guess = extractJsonValue(body, "guess");

            if (roundId == null || guess == null) {
                sendJson(exchange, 400, "{\"error\":\"Missing roundId or guess\"}");
                return;
            }

            GameSession session = SESSIONS.get(roundId);
            if (session == null) {
                sendJson(exchange, 404, "{\"error\":\"Round not found\"}");
                return;
            }

            String normalizedGuess = guess.trim().toLowerCase();
            if (normalizedGuess.equals(session.answer)) {
                SESSIONS.remove(roundId);
                sendJson(exchange, 200,
                    "{\"status\":\"correct\",\"message\":\"> Correct!\",\"attemptsLeft\":"
                        + session.attemptsLeft + "}");
                return;
            }

            session.attemptsLeft -= 1;
            if (session.attemptsLeft <= 0) {
                SESSIONS.remove(roundId);
                String payload = "{"
                    + "\"status\":\"lost\","
                    + "\"message\":\"> Wrong guess. Try again.\","
                    + "\"attemptsLeft\":0,"
                    + "\"answer\":\"" + escapeJson(session.answer) + "\""
                    + "}";
                sendJson(exchange, 200, payload);
                return;
            }

            String payload = "{"
                + "\"status\":\"wrong\","
                + "\"message\":\"> Wrong guess. Try again.\","
                + "\"attemptsLeft\":" + session.attemptsLeft
                + "}";
            sendJson(exchange, 200, payload);
        }
    }

    private static String readBody(InputStream stream) throws IOException {
        return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
    }

    private static String extractJsonValue(String json, String key) {
        String marker = "\"" + key + "\"";
        int markerIndex = json.indexOf(marker);
        if (markerIndex < 0) {
            return null;
        }

        int colonIndex = json.indexOf(':', markerIndex + marker.length());
        if (colonIndex < 0) {
            return null;
        }

        int firstQuote = json.indexOf('"', colonIndex + 1);
        if (firstQuote < 0) {
            return null;
        }

        int secondQuote = json.indexOf('"', firstQuote + 1);
        if (secondQuote < 0) {
            return null;
        }

        return json.substring(firstQuote + 1, secondQuote);
    }

    private static void sendJson(HttpExchange exchange, int statusCode, String json) throws IOException {
        addCorsHeaders(exchange);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(statusCode, data.length);
        try (OutputStream outputStream = exchange.getResponseBody()) {
            outputStream.write(data);
        }
    }

    private static void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static String escapeJson(String text) {
        return text.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}