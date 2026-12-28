cmake_minimum_required(VERSION 3.22.1)

project(prism_loader VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(PRISM_BUILD_TESTS "Build standalone host C++20 unit tests" OFF)

set(PRISM_CORE_SOURCES
    src/PrismRuntimeDetector.cpp
    src/PrismZoomController.cpp
    src/PrismNativeBridge.cpp
)

add_library(prism_loader SHARED
    ${PRISM_CORE_SOURCES}
)

target_include_directories(prism_loader
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}/include
        ${CMAKE_CURRENT_SOURCE_DIR}/src
)

target_compile_options(prism_loader
    PRIVATE
        -Wall
        -Wextra
        -Wpedantic
        -Werror
        -fvisibility=hidden
)

# Ensure JNI and C ABI symbols remain exported cleanly
target_compile_options(prism_loader PRIVATE -fvisibility-inlines-hidden)

if(ANDROID)
    if(NOT "${ANDROID_ABI}" STREQUAL "arm64-v8a")
        message(WARNING "PRISM native loader primary target ABI is arm64-v8a (building for ${ANDROID_ABI}).")
    endif()
    find_library(LOG_LIB log REQUIRED)
    target_link_libraries(prism_loader PRIVATE ${LOG_LIB})
    # Support 16 KB page alignment required by Android 15+ devices
    target_link_options(prism_loader PRIVATE "-Wl,-z,max-page-size=16384")
else()
    find_package(Threads REQUIRED)
    target_link_libraries(prism_loader PRIVATE Threads::Threads)
endif()

if(PRISM_BUILD_TESTS)
    enable_testing()
    add_executable(prism_native_tests
        tests/prism_native_tests.cpp
        ${PRISM_CORE_SOURCES}
    )
    target_include_directories(prism_native_tests
        PRIVATE
            ${CMAKE_CURRENT_SOURCE_DIR}/include
            ${CMAKE_CURRENT_SOURCE_DIR}/src
    )
    target_compile_options(prism_native_tests
        PRIVATE
            -Wall
            -Wextra
            -Wpedantic
            -Werror
    )
    find_package(Threads REQUIRED)
    target_link_libraries(prism_native_tests PRIVATE Threads::Threads)
    add_test(NAME prism_native_tests COMMAND prism_native_tests)
endif()
